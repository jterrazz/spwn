import type {
    Connection as Accepted,
    Listener as Listening,
    Peer,
} from '@spwn/core/engine/system/contract';
import type { Handler } from '@spwn/core/kernel/call/call';
import { serve as answer } from '@spwn/core/kernel/command/wire';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { within } from './bounded.ts';
import type { Bound } from './bounded.ts';
import { stamped } from './stamped.ts';

// value: what the engine writes its log to, a line at a time.
export type Log = { readonly write: (line: string) => void };

// value: the lines the engine's log says for a connection it closed unanswered, one per cause (GUIDE-FIX finding 10): a
// value: peer of another user; one whose user the kernel could not read, with its errno, which a peer that left before
// value: it was read is too; and any, where the engine reads no peer.
export const unanswered = "a connection of a user other than the engine's was closed unanswered";
export function unreadable(errno: number): string {
    return `a connection whose user the kernel could not read (errno ${String(errno)}), a peer gone before it was read among them, was closed unanswered`;
}
export const unreadAll = 'a connection was closed unanswered: this engine reads no peer';

// invariant: a connection is answered only when the kernel says its peer runs as `user`; any other is refused with
// invariant: the one line of its cause, so an unreadable peer is never logged as another user.
export async function refusedPeer(
    peer: Peer | undefined,
    connection: object,
    user: number,
): Promise<string | undefined> {
    if (peer === undefined) {
        return unreadAll;
    }
    const told = await peer(connection);
    if ('errno' in told) {
        return unreadable(told.errno);
    }
    return told.value === user ? undefined : unanswered;
}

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

// invariant: once the engine ends, what it took is waited for no longer than its grace: what has not ended by then is
// counted in one line of the log, by its number alone, and holds the engine no more.
export async function drained(
    taken: ReadonlySet<Promise<void>>,
    asked: Logged & { readonly bound?: Bound | undefined },
    what: string,
): Promise<void> {
    if (await within(Promise.all(taken), asked.bound)) {
        return;
    }
    const left = taken.size;
    write(asked.log, asked.now(), {
        about: 'engine',
        says: `${String(left)} ${what}${left === 1 ? '' : 's'} had not ended within ${String(asked.bound?.grace)} ms of the end`,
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
// handed, is closed unanswered, and the log says so in one line. Each connection answers one call of those handed, as
// `guarded` guards them, and is closed when it has answered or when the engine ends; this ends once the socket is let
// go and every connection taken answered, or once the grace it is handed has passed since.
export async function serve(
    context: Context,
    listener: Listening,
    asked: Logged & {
        // value: what is done once a connection's call answered; none does nothing.
        readonly answered?: (() => void) | undefined;
        readonly bound?: Bound | undefined;
        readonly calls: readonly Handler[];
        readonly peer: Peer | undefined;
        readonly user: number;
    },
): Promise<void> {
    const handlers = asked.calls;
    const unwatch = closedOn(context, () => {
        listener.stop();
    });
    const taken = new Set<Promise<void>>();
    for (
        let connection = await listener.accept();
        connection !== undefined;
        connection = await listener.accept()
    ) {
        const refusal = await refusedPeer(asked.peer, connection.raw, asked.user);
        if (refusal === undefined) {
            const one = connection;
            tracked(taken, async () => {
                await answered(context, one, handlers);
                asked.answered?.();
            });
        } else {
            connection.close();
            write(asked.log, asked.now(), { about: 'engine', says: refusal });
        }
    }
    unwatch();
    await drained(taken, asked, 'call');
}
