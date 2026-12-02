import type {
    Connection as Accepted,
    Listener as Listening,
    Peer,
} from '@spwn/core/engine/system/contract';
import { brick } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { serve as answer } from '@spwn/core/kernel/command/wire';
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
    asked: Logged & {
        readonly calls: readonly Handler[];
        readonly peer: Peer | undefined;
        readonly user: number;
    },
): Promise<void> {
    const handlers = asked.calls.map((handler) => logging(handler, asked));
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
