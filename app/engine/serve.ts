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

// value: what the engine writes its log to, a line at a time.
export type Log = { readonly write: (line: string) => void };

// value: the line the engine's log says for a connection it closed unanswered.
const unanswered =
    "a connection of a user other than the engine's, or of no user the kernel says, was closed unanswered";

// value: one line of the log: the time to the second, the part of the program it is about, and what it says, tab
// apart; a line that cannot be written is lost, and the engine goes on.
export function write(log: Log, about: string, says: string): void {
    try {
        log.write(`${new Date().toISOString().replace(/\.\d{3}Z$/u, 'Z')}\t${about}\t${says}\n`);
    } catch {
        return;
    }
}

// value: whether the kernel says the peer of a connection runs as the user the engine runs as; with no reader of a
// peer, no connection is.
export async function owned(peer: Peer | undefined, connection: object): Promise<boolean> {
    if (peer === undefined) {
        return false;
    }
    const told = await peer(connection);
    return 'value' in told && told.value === (process.getuid?.() ?? -1);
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
    const one = settled();
    set.add(one);
    const forgotten = async (): Promise<void> => {
        await one;
        set.delete(one);
    };
    void forgotten();
}

// invariant: a call that fails is a line of the log, said under the noun of its call, by its code alone, never its
// input.
function logging(handler: Handler, log: Log): Handler {
    return {
        invoke: async (context, input, each) => {
            try {
                return await handler.invoke(context, input, each);
            } catch (error) {
                const meta = handler.meta();
                write(log, brick(meta), `${meta.name} refused: ${from(error).mode.code}`);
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
    asked: {
        readonly calls: readonly Handler[];
        readonly log: Log;
        readonly peer: Peer | undefined;
    },
): Promise<void> {
    const handlers = asked.calls.map((handler) => logging(handler, asked.log));
    const unwatch = closedOn(context, () => {
        listener.stop();
    });
    const taken = new Set<Promise<void>>();
    for (
        let connection = await listener.accept();
        connection !== undefined;
        connection = await listener.accept()
    ) {
        if (await owned(asked.peer, connection.raw)) {
            const one = connection;
            tracked(taken, async () => {
                await answered(context, one, handlers);
            });
        } else {
            connection.close();
            write(asked.log, 'engine', unanswered);
        }
    }
    unwatch();
    await Promise.all(taken);
}
