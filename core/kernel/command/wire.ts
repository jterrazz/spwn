import { badInput, isPanic, isPlanning, planning, unknown, writtenOnce } from '../call/call.ts';
import type { Handler, Meta } from '../call/call.ts';
import { marshal } from '../call/json.ts';
import { isGiven, isNamed, namedOf, typedOf } from '../confirmation/confirmation.ts';
import { value, withCancel, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';
import type { FailureError } from '../failure/failure.ts';
import { from } from '../failure/mode.ts';
import { askedLine, askedOf, targeted, writtenTwice } from './asked.ts';
import type { Asked } from './asked.ts';
import { carriedOf, carry, failureOf } from './carried.ts';
import { fieldsOf } from './document.ts';
import { encoder, lines } from './lines.ts';
import type { Connection, Dialled, Lines } from './lines.ts';
import { broke, lost } from './modes.ts';
import { worded } from './word.ts';

// value: one line of what that program answers: a document of a watch, the answer, the failure, or none of them.
export type Heard =
    | { readonly answer: unknown; readonly kind: 'answer' }
    | { readonly each: unknown; readonly kind: 'each' }
    | { readonly failure: FailureError; readonly kind: 'failure' }
    | { readonly kind: 'none' }
    | { readonly kind: 'operation'; readonly operation: unknown };

// value: the key of a call's context that holds what tells its operation lines.
const teller = Symbol('operating');

class Teller {
    constructor(readonly tell: (operation: unknown) => void) {}
}

// value: a context that tells each operation document handed to `tell` as a line of the wire.
export function operatingOn(context: Context, tell: (operation: unknown) => void): Context {
    return withValue(context, teller, new Teller(tell));
}

// value: what tells the operation lines of the call this context answers, none for a call that is not declared to
// last (plan amendment 160, JUDGEMENT-2026-12-05 section 1.5).
export function operating(context: Context): ((operation: unknown) => void) | undefined {
    const held = value(context, teller);
    return held instanceof Teller ? held.tell : undefined;
}

// invariant: a line answered is written as Go writes its struct: the one field it holds, a document as `marshal`
// writes it and a failure whole, as `carry` crosses it.
export function toldLine(line: Heard): string {
    switch (line.kind) {
        case 'answer': {
            return `{"answer":${marshal(line.answer)}}`;
        }
        case 'each': {
            return `{"each":${marshal(line.each)}}`;
        }
        case 'failure': {
            return `{"failure":${marshal(carry(line.failure))}}`;
        }
        case 'operation': {
            return `{"operation":${marshal(line.operation)}}`;
        }
        default: {
            return '{}';
        }
    }
}

// value: a document read back as it was written, its keys in their order: the line is its type.
function parsed(raw: string): unknown {
    return JSON.parse(raw) as unknown;
}

// invariant: a line answered is read as Go reads it into its struct: a failure first, then an answer, then a document
// of a watch, then an operation, each field matched in any case and a key it does not name passed over.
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
            throw broke.of(handler.meta().name);
        }
        throw error;
    }
}

// invariant: the input is read whole before anything reads part of it: one written twice is refused (WIRE-ONE-KEY),
// then the target is placed, then the word is judged, then the call runs.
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
        const word = { named: asked.typed !== '', typed: asked.typed, yes: asked.confirmed };
        const confirmed = worded(context, meta, input, word);
        const asking = asked.planned ? planning(confirmed) : confirmed;
        return { answer: await invoked(asking, handler, input, each), kind: 'answer' };
    } catch (error) {
        return { failure: from(error), kind: 'failure' };
    }
}

async function aborted(context: Context): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    if (context.signal.aborted) {
        resolve(undefined);
    } else {
        context.signal.addEventListener(
            'abort',
            () => {
                resolve(undefined);
            },
            { once: true },
        );
    }
    await promise;
}

// value: the watch ended by its reader going, or by its context ending first; a read that fails is a reader gone.
async function ended(reading: Lines, watching: Context, gone: () => void): Promise<void> {
    try {
        await Promise.race([reading.drain(), aborted(watching)]);
    } catch {
        return;
    } finally {
        gone();
    }
}

// value: the context a watch or a follow answers in: it ends when its reader goes, the end of what the connection
// reads after the call; and its end, which ends it and waits for the watch of its reader to settle.
function watched(context: Context, reading: Lines): readonly [Context, () => Promise<void>] {
    const [watching, gone] = withCancel(context);
    const ending = ended(reading, watching, gone);
    return [
        watching,
        async () => {
            gone();
            await ending;
        },
    ];
}

async function unwatched(): Promise<void> {
    await Promise.resolve();
}

// invariant: one connection answers one call. The call is found among the handlers by its name, asked with the word
// when it was given, and answered as lines: each document of a watch, then the answer or the failure. A watch or a
// follow ends when its reader goes: the end of what the connection reads after the call ends it, so no watch outlives
// the one who asked it. Any other call keeps the context it is handed, which may outlive its answer.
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
    const [watching, gone] =
        meta.watch || meta.follows ? watched(context, reading) : [context, unwatched];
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
            throw lost.because(meta.name, error);
        }
    }
    if (context.signal.aborted) {
        return undefined;
    }
    throw lost.because(meta.name, new Error('EOF'));
}

async function listened(
    meta: Meta,
    context: Context,
    reading: Lines,
    each: ((document: unknown) => void) | undefined,
): Promise<unknown> {
    for (;;) {
        const read = await nextHeard(meta, context, reading);
        if (read === undefined) {
            return undefined;
        }
        if (read.kind === 'failure') {
            throw read.failure;
        }
        if (read.kind === 'answer') {
            return read.answer;
        }
        if (read.kind === 'each' && each !== undefined) {
            each(read.each);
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
        call: meta.name,
        confirmed: isGiven(context),
        input: asking.input,
        planned: isPlanning(context),
        target: '',
        typed: isNamed(context) ? namedOf(context) : typedOf(context),
    });
    try {
        send(connection, line);
    } catch (error) {
        throw lost.because(meta.name, error);
    }
    return await listened(meta, context, lines(connection), asking.each);
}

async function dialled(meta: Meta, dial: () => Promise<Dialled>): Promise<Dialled> {
    try {
        return await dial();
    } catch (error) {
        throw lost.because(meta.name, error);
    }
}

// value: a call answered by a program in another process, reached through what `dial` opens: the same declaration,
// and the same documents, so that it is drawn as a call answered here is. The connection is closed once the call is
// answered, and as soon as the context it is asked in ends.
export function remote(meta: Meta, dial: () => Promise<Dialled>): Handler {
    return {
        invoke: async (context, input, each) => {
            const connection = await dialled(meta, dial);
            const close = (): void => {
                connection.close();
            };
            context.signal.addEventListener('abort', close, { once: true });
            if (context.signal.aborted) {
                close();
            }
            try {
                return await remotely(meta, connection, context, { each, input });
            } finally {
                context.signal.removeEventListener('abort', close);
                close();
            }
        },
        meta: () => meta,
    };
}
