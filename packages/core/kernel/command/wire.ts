import { badInput, isPanic, isPlanning, planning, unknown, writtenOnce } from '../call/call.ts';
import type { Handler, Meta } from '../call/call.ts';
import { halts } from '../call/halts.ts';
import { marshal } from '../call/json.ts';
import { spelledOf } from '../call/spelled.ts';
import { isGiven, namedOf, typedOf } from '../confirmation/confirmation.ts';
import type { Context } from '../confirmation/context.ts';
import { drainingOn } from '../confirmation/drained.ts';
import { shownOf } from '../confirmation/known.ts';
import type { FailureError } from '../failure/failure.ts';
import { from } from '../failure/mode.ts';
import { askedLine, askedOf, targeted, writtenTwice } from './asked.ts';
import type { Asked } from './asked.ts';
import { carriedOf, carry, failureOf } from './carried.ts';
import { fieldsOf } from './document.ts';
import { halted } from './halting.ts';
import { cancelLine, goesOn, GoesOnError, leaving } from './leaving.ts';
import { encoder, lines } from './lines.ts';
import type { Connection, Dialled, Lines } from './lines.ts';
import { broke, cancelLost, lost } from './modes.ts';
import { operating, operatingOn } from './operation.ts';
import { worded, wordOf } from './word.ts';

// value: one line of what that program answers: a document of a watch, the answer, the failure, or none of them.
export type Heard =
    | { readonly answer: unknown; readonly kind: 'answer' }
    | { readonly each: unknown; readonly kind: 'each' }
    | { readonly failure: FailureError; readonly kind: 'failure' }
    | { readonly kind: 'none' }
    | { readonly kind: 'operation'; readonly operation: unknown };

// invariant: a line answered is written as Go writes its struct: the one field it holds, a document as `marshal` writes it and a failure whole, as `carry` crosses it.
export function toldLine(line: Heard): string {
    if (line.kind === 'failure') {
        return `{"failure":${marshal(carry(line.failure))}}`;
    }
    if (line.kind === 'none') {
        return '{}';
    }
    const told: Readonly<Record<string, unknown>> = line;
    return `{"${line.kind}":${marshal(told[line.kind])}}`;
}

// value: a document read back as it was written, its keys in their order: the line is its type.
function parsed(raw: string): unknown {
    return JSON.parse(raw) as unknown;
}

// invariant: a line answered is read as Go reads it into its struct: a failure first, then an answer, then a document of a watch, then an operation, each field matched in any case and a key it does not name passed over.
export function heardOf(line: string): Heard {
    const read = fieldsOf(line, ['each', 'answer', 'failure', 'operation'] as const);
    const failure = read.failure === undefined ? undefined : carriedOf(read.failure);
    if (failure !== undefined) {
        return { failure: failureOf(failure), kind: 'failure' };
    }
    if (read.answer !== undefined) {
        return { answer: parsed(read.answer), kind: 'answer' };
    }
    if (read.each !== undefined) {
        return { each: parsed(read.each), kind: 'each' };
    }
    return read.operation === undefined
        ? { kind: 'none' }
        : { kind: 'operation', operation: parsed(read.operation) };
}

function send(connection: Connection, line: string): void {
    connection.write(encoder.encode(`${line}\n`));
}

// invariant: the one place a call that panics is caught, for every call the engine serves: a thrown value no code
// threw on purpose is answered as `broke`, naming the call and never what it held, which may be a secret, and the
// process serves on.
async function invoked(
    context: Context,
    handler: Handler,
    input: string,
    each: (document: unknown) => void,
): Promise<unknown> {
    try {
        return await handler.invoke(context, input, each);
    } catch (error) {
        if (isPanic(error)) {
            throw broke.of(spelledOf(handler.meta().name));
        }
        throw error;
    }
}

// invariant: the input is read whole before anything reads part of it: one written twice is refused, then the target is
// placed, then the word is judged, then the call runs.
async function answered(
    context: Context,
    handler: Handler,
    asked: Asked,
    each: (document: unknown) => void,
): Promise<Heard> {
    const meta = handler.meta();
    try {
        writtenOnce(meta.name, asked.input);
        const input = targeted(meta, asked.input, asked.target);
        const word = wordOf(asked);
        const confirmed = worded(context, meta, input, word);
        const asking = asked.planned ? planning(confirmed) : confirmed;
        return { answer: await invoked(asking, handler, input, each), kind: 'answer' };
    } catch (error) {
        return { failure: from(error), kind: 'failure' };
    }
}

// invariant: one connection answers one call. The call is found among the handlers by its name, asked with the word
// when it was given, and answered as lines: each document of a watch, then the answer or the failure. What the going
// of its reader ends is `leaving`'s to say.
export async function serve(
    context: Context,
    connection: Connection,
    handlers: readonly Handler[],
): Promise<void> {
    const reading = lines(connection);
    const line = await reading.next();
    if (line === undefined) {
        throw new Error('EOF');
    }
    const asked = askedOf(line);
    const again = writtenTwice(line);
    if (again !== undefined) {
        const cause = new TypeError(
            `json: the key ${JSON.stringify(again)} writes a field of the line again`,
        );
        send(
            connection,
            toldLine({ failure: badInput.because(asked.call, cause), kind: 'failure' }),
        );
        return;
    }
    const handler = handlers.findLast((one) => one.meta().name === asked.call);
    if (handler === undefined) {
        send(connection, toldLine({ failure: unknown.of(asked.call), kind: 'failure' }));
        return;
    }
    const meta = handler.meta();
    const [watching, gone] = leaving(drainingOn(context, connection.drained), reading, {
        attended: asked.attended === true,
        input: asked.input,
        meta,
    });
    const asking =
        meta.lasts === 'operation'
            ? operatingOn(watching, (operation) => {
                  send(connection, toldLine({ kind: 'operation', operation }));
              })
            : watching;
    try {
        const each = (document: unknown): void => {
            send(connection, toldLine({ each: document, kind: 'each' }));
        };
        send(connection, toldLine(await answered(asking, handler, asked, each)));
    } finally {
        await gone();
    }
}

// invariant: what the engine wrote is read and parsed here alone, so a line it did not write whole, or a connection
// that ends before the answer, is a lost engine, and nothing a face does with a document is told as one. A connection
// that ends once the context it was asked in ended answers nothing.
async function nextHeard(meta: Meta, context: Context, reading: Lines): Promise<Heard | undefined> {
    try {
        const line = await reading.next();
        if (line !== undefined) {
            return heardOf(line);
        }
    } catch (error) {
        if (!context.signal.aborted) {
            throw lost.because(spelledOf(meta.name), error);
        }
    }
    if (context.signal.aborted) {
        return undefined;
    }
    throw lost.because(spelledOf(meta.name), new Error('EOF'));
}

async function listened(
    meta: Meta,
    context: Context,
    reading: Lines,
    each: ((document: unknown) => void) | undefined,
): Promise<unknown> {
    for (;;) {
        const read = await nextHeard(meta, context, reading);
        if (read === undefined || read.kind === 'answer') {
            return read?.answer;
        }
        if (read.kind === 'failure') {
            throw read.failure;
        }
        if (read.kind === 'each' && each !== undefined) {
            each(read.each);
        }
        if (read.kind === 'operation') {
            operating(context)?.(read.operation);
        }
    }
}

async function remotely(
    meta: Meta,
    connection: Dialled,
    context: Context,
    asking: { readonly each: ((document: unknown) => void) | undefined; readonly input: string },
): Promise<unknown> {
    const line = askedLine({
        attended: halts(meta, asking.input),
        call: meta.name,
        confirmed: isGiven(context),
        input: asking.input,
        planned: isPlanning(context),
        seen: shownOf(context),
        target: '',
        typed: typedOf(context) || namedOf(context),
    });
    try {
        send(connection, line);
    } catch (error) {
        throw lost.because(spelledOf(meta.name), error);
    }
    const answer = await listened(meta, context, lines(connection), asking.each);
    if (answer === undefined && context.signal.aborted && goesOn(meta, context, asking.input)) {
        throw new GoesOnError(meta);
    }
    return answer;
}

async function dialled(meta: Meta, dial: () => Promise<Dialled>): Promise<Dialled> {
    try {
        return await dial();
    } catch (error) {
        throw lost.because(spelledOf(meta.name), error);
    }
}

// value: the person's leave told on the connection; one that takes no more words is closed.
function cancelled(connection: Dialled, sent: () => void): () => void {
    return () => {
        try {
            send(connection, cancelLine);
            sent();
        } catch {
            connection.close();
        }
    };
}

// value: a call answered by a program in another process, reached through what `dial` opens: the same declaration,
// and the same documents, so that it is drawn as a call answered here is. The connection is closed once the call is
// answered, and as soon as the context it is asked in ends. The lines of its operation are told to whoever hears them in
// that context, and to nobody otherwise.
// invariant: a call that halts is told that its context ended and is listened to until it says how it ended, so the
// person who cancelled is told what stayed, and whoever hears it in that context (`haltingOn`) that the cancel was
// sent, then that the call answered all the same. An engine that goes before it said so is told as one whose end is
// not known. An act that goes on without its asker is told as one, by `GoesOnError`,
// and a call whose context had ended before it was asked is never asked.
export function remote(meta: Meta, dial: () => Promise<Dialled>): Handler {
    return {
        invoke: async (context, input, each) => {
            const connection = await dialled(meta, dial);
            const close = (): void => {
                connection.close();
            };
            const unasked = context.signal.aborted;
            let cancelling = false;
            const cancel = cancelled(connection, () => {
                halted(context, meta);
            });
            const leave = (): void => {
                cancelling = halts(meta, input);
                (cancelling ? cancel : close)();
            };
            context.signal.addEventListener('abort', leave, { once: true });
            try {
                if (unasked) {
                    return;
                }
                const answer = await remotely(meta, connection, context, { each, input });
                if (cancelling) {
                    if (answer === undefined) {
                        throw cancelLost.of(spelledOf(meta.name));
                    }
                    halted(context, meta, true);
                }
                return answer;
            } finally {
                context.signal.removeEventListener('abort', leave);
                close();
            }
        },
        meta: () => meta,
    };
}
