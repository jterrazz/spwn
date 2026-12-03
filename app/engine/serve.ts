import type {
    Connection as Accepted,
    Listener as Listening,
    Peer,
} from '@spwn/core/engine/system/contract';
import { brick, isPanic } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { serve as answer } from '@spwn/core/kernel/command/wire';
import { withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';

import { stamped } from './stamped.ts';

// value: what the engine writes its log to, a line at a time.
export type Log = { readonly write: (line: string) => void };

// value: the line the engine's log says for a connection it closed unanswered.
export const unanswered =
    "a connection of a user other than the engine's, or of no user the kernel says, was closed unanswered";

// value: one line of the log: the time it is written at, to the second, the part of the program it is about, and what
// it says, tab apart; a line that cannot be written is lost, and the engine goes on.
export function write(
    log: Log,
    at: number,
    line: { readonly about: string; readonly says: string },
): void {
    try {
        log.write(`${stamped(at)}\t${line.about}\t${line.says}\n`);
    } catch {
        return;
    }
}

// value: whether the kernel says the peer of a connection runs as `user`, the user the engine runs as; with no reader
// of a peer, no connection is.
export async function owned(
    peer: Peer | undefined,
    connection: object,
    user: number,
): Promise<boolean> {
    if (peer === undefined) {
        return false;
    }
    const told = await peer(connection);
    return 'value' in told && told.value === user;
}

// value: a connection closed as soon as the context it serves in ends; what it hands back stops watching.
export function closedOn(context: Context, close: () => void): () => void {
    context.signal.addEventListener('abort', close, { once: true });
    if (context.signal.aborted) {
        close();
    }
    return () => {
        context.signal.removeEventListener('abort', close);
    };
}

// value: work kept in a set while it runs, and taken out of it once it ended, however it ended.
export function tracked(set: Set<Promise<void>>, work: () => Promise<void>): void {
    const settled = async (): Promise<void> => {
        try {
            await work();
        } catch {
            return;
        }
    };
    const ending = settled();
    const held: { kept?: Promise<void> } = {};
    const forgotten = async (): Promise<void> => {
        await ending;
        if (held.kept !== undefined) {
            set.delete(held.kept);
        }
    };
    held.kept = forgotten();
    set.add(held.kept);
}

// value: the log as the engine writes it, with the time of the wall it reads its lines at.
export type Logged = { readonly log: Log; readonly now: () => number };

// value: what is handed every act that ended: the name of its call, how long it ran in milliseconds once it ran
// alone, and what it ended on, none when it answered.
export type Ended = (name: string, took: number, error: unknown) => void;

// value: what keeps a line of the journal for an act that ended, by the name of its call and what it ended on.
export type Keep = (context: Context, name: string, error: unknown) => Promise<void>;

// value: what the guarded calls are handed beside the log: the calls, the clock an act is timed on, none reading the
// log's, what is handed every act that ended and what keeps its line of the journal, none handing or keeping nothing.
export type Guards = Logged & {
    readonly calls: readonly Handler[];
    readonly clock?: (() => number) | undefined;
    readonly ended?: Ended | undefined;
    readonly keep?: Keep | undefined;
};

// value: the engine's one turn: a call runs alone once every call that took it before has ended, and holds it to its
// own end.
export class One {
    #tail: Promise<void> = Promise.resolve();
    #held = false;

    held(): boolean {
        return this.#held;
    }

    async alone<T>(work: () => Promise<T>): Promise<T> {
        const before = this.#tail;
        const { promise, resolve } = Promise.withResolvers<undefined>();
        this.#tail = promise;
        await before;
        this.#held = true;
        try {
            return await work();
        } finally {
            this.#held = false;
            resolve(undefined);
        }
    }
}

// invariant: a call that fails is a line of the log, said under the noun of its call, by its code alone, never its
// input.
function logging(handler: Handler, logged: Logged): Handler {
    return {
        invoke: async (context, input, each) => {
            try {
                return await handler.invoke(context, input, each);
            } catch (error) {
                const meta = handler.meta();
                write(logged.log, logged.now(), {
                    about: brick(meta),
                    says: `${meta.name} refused: ${from(error).mode.code}`,
                });
                throw error;
            }
        },
        meta: () => handler.meta(),
    };
}

function alone(handler: Handler, one: One): Handler {
    return {
        invoke: async (context, input, each) =>
            await one.alone(async () => await handler.invoke(context, input, each)),
        meta: () => handler.meta(),
    };
}

// invariant: a watch and a follow answer in a context that ends when the engine ends, so they never hold it open.
function watched(handler: Handler, watching: Context): Handler {
    return {
        invoke: async (context, input, each) => {
            const [asking, stop] = withCancel(context);
            const unwatch = closedOn(watching, stop);
            try {
                return await handler.invoke(asking, input, each);
            } finally {
                unwatch();
                stop();
            }
        },
        meta: () => handler.meta(),
    };
}

// invariant: what is handed an act that ended never changes what the act answers, and a thrown value no code threw
// on purpose, which may hold anything the act held, is handed to nothing: it passes on to the one place that serves
// calls, which answers it as broken.
function ending(error: unknown, hand: (error: unknown) => void): void {
    if (error !== undefined && isPanic(error)) {
        return;
    }
    try {
        hand(error);
    } catch {
        return;
    }
}

// invariant: an act is timed from the moment it runs alone to its end, never while it waits for the call before it,
// and what it ended on is handed by its declared name, whatever it answered.
function timed(handler: Handler, ended: Ended, clock: () => number): Handler {
    return {
        invoke: async (context, input, each) => {
            const began = clock();
            const name = handler.meta().name;
            try {
                const out = await handler.invoke(context, input, each);
                ending(undefined, () => {
                    ended(name, clock() - began, undefined);
                });
                return out;
            } catch (error) {
                ending(error, (failure) => {
                    ended(name, clock() - began, failure);
                });
                throw error;
            }
        },
        meta: () => handler.meta(),
    };
}

// value: a context with the values of the one it is handed, which no end of that one ends.
function unended(context: Context): Context {
    return { signal: new AbortController().signal, values: context.values };
}

async function journal(keep: Keep, context: Context, name: string, error: unknown): Promise<void> {
    if (error !== undefined && isPanic(error)) {
        return;
    }
    try {
        await keep(unended(context), name, error);
    } catch {
        return;
    }
}

// invariant: an act is a call that asks for the word before it runs. Each one that ended keeps one line of the
// journal, by its declared name and what it ended on, once the engine is free for the next call; the answer is the
// act's, whether the line was kept or not.
function journaled(handler: Handler, keep: Keep): Handler {
    return {
        invoke: async (context, input, each) => {
            const name = handler.meta().name;
            let out: unknown;
            try {
                out = await handler.invoke(context, input, each);
            } catch (error) {
                await journal(keep, context, name, error);
                throw error;
            }
            await journal(keep, context, name, undefined);
            return out;
        },
        meta: () => handler.meta(),
    };
}

// invariant: a watch and a follow answer beside the other calls, in a context that ends with the engine; every other
// call runs alone, to its end, and an act, a call that asks its word, is timed while it runs alone and handed with
// what it ended on, then journaled. A call that fails is a line of the log, by its code alone.
export function guarded(one: One, watching: Context, asked: Guards): readonly Handler[] {
    const { ended, keep } = asked;
    const clock = asked.clock ?? asked.now;
    return asked.calls.map((handler) => {
        const meta = handler.meta();
        const acting =
            meta.confirms && ended !== undefined ? timed(handler, ended, clock) : handler;
        const answering =
            meta.watch || meta.follows
                ? logging(watched(handler, watching), asked)
                : logging(alone(acting, one), asked);
        return meta.confirms && keep !== undefined ? journaled(answering, keep) : answering;
    });
}

async function answered(
    context: Context,
    connection: Accepted,
    handlers: readonly Handler[],
): Promise<void> {
    const unwatch = closedOn(context, () => {
        connection.close();
    });
    try {
        await answer(context, connection, handlers);
    } finally {
        unwatch();
        connection.close();
    }
}

// invariant: beside the socket's mode, a connection is answered only when the kernel says its peer runs as the
// engine's own user: a peer of another user, one whose user cannot be read, or any peer when no reader of a peer is
// handed, is closed unanswered, and the log says so in one line. Each connection answers one call, and is closed when
// it has answered or when the engine ends; this ends once the socket is let go and every connection taken answered.
export async function serve(
    context: Context,
    listener: Listening,
    asked: Guards & {
        readonly peer: Peer | undefined;
        readonly user: number;
    },
): Promise<void> {
    const handlers = guarded(new One(), context, asked);
    const unwatch = closedOn(context, () => {
        listener.stop();
    });
    const taken = new Set<Promise<void>>();
    for (
        let connection = await listener.accept();
        connection !== undefined;
        connection = await listener.accept()
    ) {
        if (await owned(asked.peer, connection.raw, asked.user)) {
            const one = connection;
            tracked(taken, async () => {
                await answered(context, one, handlers);
            });
        } else {
            connection.close();
            write(asked.log, asked.now(), { about: 'engine', says: unanswered });
        }
    }
    unwatch();
    await Promise.all(taken);
}
