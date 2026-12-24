import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import { cancelledCopy, unknownCopy } from '../../contract/cancelled.ts';
import type { CopyInput } from '../../contract/inputs.ts';
import { hostFailed, unreached } from '../../contract/modes.ts';
import { idle } from '../../contract/resting.ts';
import { ended } from '../domain/copy.ts';
import { runs } from '../domain/made.ts';
import { ran } from './carried.ts';
import type { Reached } from './carried.ts';
import type { Said } from './gateway/guest.ts';
import type { Machines } from './machines.ts';
import { swept } from './tidied.ts';

// value: how long a copy cancelled waits for its machine to say how it ended, and how long between two looks.
const longest = 30_000;
const pause = 200;

const part = 256 * 1024;

// value: what a race answers when nothing came yet.
const none = 'none';

async function gone(signal: AbortSignal): Promise<typeof none> {
    const { promise, resolve } = Promise.withResolvers<typeof none>();
    const leave = (): void => {
        resolve(none);
    };
    signal.addEventListener('abort', leave, { once: true });
    if (signal.aborted) {
        leave();
    }
    return await promise;
}

async function paused(): Promise<typeof none> {
    const { promise, resolve } = Promise.withResolvers<typeof none>();
    setTimeout(() => {
        resolve(none);
    }, pause);
    return await promise;
}

async function* sliced(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
    for (let at = 0; at < bytes.length; at += part) {
        yield await Promise.resolve(bytes.subarray(at, at + part));
    }
}

// invariant: what a machine is sent ends where the copy is cancelled, as an input that ends: its script then finds
// fewer bytes than it was promised, writes nothing and takes away what it laid, where a script killed takes nothing.
async function* until(
    signal: AbortSignal,
    parts: AsyncIterable<Uint8Array>,
): AsyncGenerator<Uint8Array> {
    const left = gone(signal);
    const reading = parts[Symbol.asyncIterator]();
    try {
        for (;;) {
            const next = await Promise.race([left, reading.next()]);
            if (next === none || signal.aborted || next.done === true) {
                return;
            }
            yield next.value;
        }
    } catch (error) {
        if (!signal.aborted) {
            throw error;
        }
    } finally {
        await reading.return?.();
    }
}

type Ended = { readonly error: unknown } | { readonly said: Said };

async function settled(answer: Promise<Said>): Promise<Ended> {
    try {
        return { said: await answer };
    } catch (error) {
        return { error };
    }
}

// value: a script that lays a copy, run in a context the copy's cancel does not end, so what it answers is known.
// invariant: once cancelled, it is asked to stop and is heard to its end: it stops as long as no name moved, and goes
// to its end past that, so its answer is what is true there. One that does not answer in time is told as unknown.
export async function halting(
    context: Context,
    reached: Reached,
    to: { readonly machine: string; readonly path: string },
    asked: {
        readonly input: AsyncIterable<Uint8Array> | Uint8Array;
        readonly words: readonly string[];
    },
): Promise<Said> {
    const { signal, values } = context;
    if (signal.aborted) {
        throw cancelledCopy.of('');
    }
    const own = new AbortController();
    const { input, words } = asked;
    const parts = input instanceof Uint8Array ? sliced(input) : input;
    const running = { input: until(signal, parts), machine: to.machine, words };
    const answer = settled(ran({ signal: own.signal, values }, reached.shell, running));
    let done = await Promise.race([answer, gone(signal)]);
    let told: readonly string[] = [];
    const late = AbortSignal.timeout(longest);
    while (done === none && !late.aborted) {
        const { notes } = await swept(context, reached, to);
        told = notes;
        done = await Promise.race([answer, paused()]);
    }
    if (done !== none && 'said' in done) {
        return done.said;
    }
    own.abort();
    if (!signal.aborted) {
        throw done === none ? undefined : done.error;
    }
    throw unknownCopy.of(told.join('; '));
}

// value: a context no cancel ends, for what is past the point of no return.
export function kept(context: Context): Context {
    return { signal: new AbortController().signal, values: context.values };
}

// invariant: bytes a cancel stopped are never whole: whoever writes them is told so before they are done.
export async function* unless(
    signal: AbortSignal,
    parts: AsyncIterable<Uint8Array>,
): AsyncGenerator<Uint8Array> {
    for await (const one of parts) {
        if (signal.aborted) {
            throw cancelledCopy.of('');
        }
        yield one;
    }
    if (signal.aborted) {
        throw cancelledCopy.of('');
    }
}

function named(failed: FailureError | undefined, destination: string): FailureError {
    const mode = failed?.mode.code === unknownCopy.code ? unknownCopy : cancelledCopy;
    const own = [cancelledCopy.code, unknownCopy.code].includes(failed?.mode.code ?? '');
    const said = own ? (failed?.subject ?? '') : '';
    return mode.of([destination, said].filter((one) => one !== '').join('; '));
}

// value: why a machine a copy lost runs nothing, as it is said now; nothing for one that runs, or that cannot be read.
async function restingOf(
    context: Context,
    machines: Machines,
    name: string,
): Promise<Mode | undefined> {
    try {
        runs(await machines.machine(context, name));
        return undefined;
    } catch (error) {
        const mode = held(error)?.mode;
        return idle.find((one) => one.code === mode?.code);
    }
}

// invariant: a copy whose person left is told as cancelled, whatever its cancel broke, but for a machine that says
// what it did to what was there. One that lost a machine that stopped says first that it stopped.
export async function toldOf(
    context: Context,
    machines: Machines,
    input: CopyInput,
    error: unknown,
): Promise<unknown> {
    const failed = held(error);
    if (context.signal.aborted) {
        return failed?.mode.code === hostFailed.code ? error : named(failed, input.destination);
    }
    if (failed?.mode.code !== unreached.code) {
        return error;
    }
    for (const raw of [input.source, input.destination]) {
        const end = ended(raw);
        if ('mac' in end) {
            continue;
        }
        const mode = await restingOf(context, machines, end.machine);
        if (mode !== undefined) {
            return mode.of(failed.subject);
        }
    }
    return error;
}
