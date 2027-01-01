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
import { share, Shares } from './shares.ts';
import type { Share } from './shares.ts';
import { stamped } from './stamped.ts';

// value: what one machine wrote to the log in an hour: since when, its lines, and those left out.
export type Spoken = { from: number; left: number; lines: number };

// value: what the engine writes its log to, a line at a time, and what each machine wrote of it this hour, by its
// creation; a log with no such count leaves nothing out.
export type Log = {
    readonly spoken?: Map<string, Spoken>;
    readonly write: (line: string) => void;
};

// value: the lines the engine's log says for a connection it closed unanswered, one per cause: a peer of another user;
// value: one still there whose user the kernel could not read, with its errno;
// value: and any, where the engine reads no peer.
export const unanswered = "a connection of a user other than the engine's was closed unanswered";
export function unreadable(errno: number): string {
    return `a connection whose user the kernel could not read (errno ${String(errno)}) was closed unanswered`;
}
export const unreadAll = 'a connection was closed unanswered: this engine reads no peer';

// invariant: a connection is answered only when the kernel says its peer runs as `user`; any other is refused with
// invariant: the one line of its cause, so an unreadable peer is never logged as another user. One that was over before
// invariant: it was read is refused with no line, since a command that leaves early is ordinary. One answered is known
// invariant: by its process, when the kernel still names it.
export async function peerOf(
    peer: Peer | undefined,
    connection: object,
    user: number,
): Promise<{ readonly pid?: number | undefined } | { readonly refused: string | undefined }> {
    if (peer === undefined) {
        return { refused: unreadAll };
    }
    const told = await peer(connection);
    if ('gone' in told) {
        return { refused: undefined };
    }
    if ('errno' in told) {
        return { refused: unreadable(told.errno) };
    }
    return told.value === user ? { pid: told.pid } : { refused: unanswered };
}

// value: the most characters of its words a line of the log keeps.
export const lineLength = 2048;

// invariant: what a line says may hold words a machine wrote, so nothing of it ends the line, adds a column or speaks to
// the terminal that shows it: every control character, line separator and bidirectional control is one space.
function plain(words: string): string {
    const short = words.length > lineLength ? `${words.slice(0, lineLength - 1)}…` : words;
    return short.toWellFormed().replaceAll(/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu, ' ');
}

// value: one line of the log: the time it is written at, to the second, the part of the program it is about, and what
// it says, tab apart; a line that cannot be written is lost, and the engine goes on.
export function write(
    log: Log,
    at: number,
    line: { readonly about: string; readonly says: string },
): void {
    try {
        log.write(`${stamped(at)}\t${plain(line.about)}\t${plain(line.says)}\n`);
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

// value: a refused connection read out, closed at once when the engine ends.
export async function leaving(
    context: Context,
    connection: Accepted,
    gone: Promise<void>,
): Promise<void> {
    const unwatch = closedOn(context, () => {
        connection.close();
    });
    try {
        await gone;
    } finally {
        unwatch();
    }
}

// invariant: beside the socket's mode, a connection is answered only when the kernel says its peer runs as the
// engine's own user: a peer of another user, one whose user cannot be read, or any peer when no reader of a peer is
// handed, is closed unanswered, and the log says so in one line, but for one over before it was read. Each connection answers one call of those handed, as
// `guarded` guards them, within the share of the program that asks (`shares.ts`), and is closed when it has answered or when the engine ends; this ends once the socket is let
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
        readonly share?: Share | undefined;
        readonly user: number;
    },
): Promise<void> {
    const handlers = asked.calls;
    const shares = new Shares(asked.share ?? share, (says) => {
        write(asked.log, asked.now(), { about: 'engine', says });
    });
    const unwatch = closedOn(context, () => {
        listener.stop();
    });
    const taken = new Set<Promise<void>>();
    // value: the connections whose call ended or never was, counted until they settle; no end of the engine waits for them.
    const lingering = new Set<Promise<void>>();
    for (
        let connection = await listener.accept();
        connection !== undefined;
        connection = await listener.accept()
    ) {
        const peer = await peerOf(asked.peer, connection.raw, asked.user);
        if ('refused' in peer) {
            connection.close();
            if (peer.refused !== undefined) {
                write(asked.log, asked.now(), { about: 'engine', says: peer.refused });
            }
            continue;
        }
        const one = shares.let(peer.pid, connection);
        if ('gone' in one) {
            tracked(lingering, async () => {
                await leaving(context, connection, one.gone);
            });
            continue;
        }
        tracked(taken, async () => {
            try {
                await answered(context, one.connection, handlers);
                asked.answered?.();
            } finally {
                tracked(lingering, async () => {
                    await leaving(context, connection, one.left());
                });
            }
        });
    }
    unwatch();
    await drained(taken, asked, 'call');
}
