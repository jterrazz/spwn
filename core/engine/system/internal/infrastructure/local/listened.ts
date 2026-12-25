import type { Socket as Raw, SocketHandler } from 'bun';

import type { Connection as Accepted, Listener as Listening } from '../../../contract/kernel.ts';
import { Drains } from './drains.ts';

type Socket = Raw<unknown>;

// value: how much one connection keeps for a reader that does not read: the most bytes that wait to be written, and
// how long a connection closed with bytes waiting lingers, in milliseconds.
export type Bounds = { readonly linger: number; readonly most: number };

// value: how much a connection keeps of what no one read yet before its socket is read no further, in bytes.
const unread = 256 * 1024;

// value: the bounds of a connection of the engine: 8 MiB, past any answer the engine writes whole, and 5 s.
export const bounds: Bounds = { linger: 5000, most: 8 * 1024 * 1024 };

type Wire = {
    readonly chunks: Uint8Array[];
    readonly drains: Drains;
    closing: boolean;
    ended: boolean;
    held: number;
    lingering: ReturnType<typeof setTimeout> | undefined;
    paused: boolean;
    readonly pending: Uint8Array[];
    readonly settled: PromiseWithResolvers<undefined>;
    waiting: ((chunk: Uint8Array | undefined) => void) | undefined;
};

// invariant: what the runtime could not write at once is kept, in order, counted, and written when the socket drains;
// a connection closed while bytes wait is ended once they are written, so an answer is never cut by its own end.
function flushed(socket: Socket, wire: Wire): void {
    for (let head = wire.pending[0]; head !== undefined; head = wire.pending[0]) {
        const wrote = socket.write(head);
        if (wrote < 0) {
            wire.pending.length = 0;
            wire.held = 0;
            break;
        }
        wire.held -= wrote;
        if (wrote < head.length) {
            wire.pending[0] = head.subarray(wrote);
            return;
        }
        wire.pending.shift();
    }
    wire.drains.told();
    if (wire.closing) {
        socket.end();
        wire.settled.resolve(undefined);
    }
}

function ended(wire: undefined | Wire): void {
    if (wire === undefined) {
        return;
    }
    wire.ended = true;
    const { waiting } = wire;
    wire.waiting = undefined;
    waiting?.(undefined);
}

// invariant: a connection is over once its socket is closed, not when its other end only stopped sending: what waits
// for that end is still held, and still cut once its linger has passed.
function over(wire: Wire): void {
    wire.pending.length = 0;
    wire.held = 0;
    clearTimeout(wire.lingering);
    wire.lingering = undefined;
    wire.drains.told();
    ended(wire);
    wire.settled.resolve(undefined);
}

// invariant: a reader that does not read is never waited for without bound: its connection is cut, what waited for
// it dropped and its reads ended, with nothing more written to it.
function cut(socket: Socket, wire: Wire): void {
    wire.closing = true;
    over(wire);
    socket.terminate();
}

// invariant: a socket whose bytes no one reads is read no further, so its sender waits and the engine keeps no more.
function received(socket: Socket, wire: undefined | Wire, chunk: Uint8Array): void {
    if (wire === undefined) {
        return;
    }
    const { waiting } = wire;
    wire.waiting = undefined;
    if (waiting === undefined) {
        wire.chunks.push(new Uint8Array(chunk));
        if (!wire.paused && wire.chunks.reduce((sum, one) => sum + one.length, 0) > unread) {
            wire.paused = true;
            socket.pause();
        }
    } else {
        waiting(new Uint8Array(chunk));
    }
}

// invariant: the bytes that wait for one reader never pass `most`: the write that would is the connection's last, and
// cuts it. A connection closed while bytes wait is cut once `linger` has passed, if they still wait.
function accepted(socket: Socket, wire: Wire, kept: Bounds): Accepted {
    return {
        close: () => {
            if (!wire.closing) {
                wire.closing = true;
                flushed(socket, wire);
                if (wire.pending.length > 0) {
                    wire.lingering = setTimeout(() => {
                        cut(socket, wire);
                    }, kept.linger);
                }
            }
        },
        cut: () => {
            cut(socket, wire);
        },
        drained: async () => {
            await wire.drains.until(wire.pending.length === 0);
        },
        raw: socket,
        read: async () => {
            const chunk = wire.chunks.shift();
            if (wire.paused && wire.chunks.length === 0) {
                wire.paused = false;
                socket.resume();
            }
            if (chunk !== undefined || wire.ended) {
                return chunk;
            }
            return await new Promise((resolve) => {
                wire.waiting = resolve;
            });
        },
        settled: async () => {
            await wire.settled.promise;
        },
        waiting: () => wire.held,
        write: (bytes) => {
            if (wire.closing || wire.ended) {
                return;
            }
            wire.pending.push(bytes);
            wire.held += bytes.length;
            if (wire.pending.length === 1) {
                flushed(socket, wire);
            }
            if (wire.held > kept.most) {
                cut(socket, wire);
            }
        },
    };
}

// value: what the runtime is told to do with each connection: each opened one handed to `opened` as the wire reads it.
function handlers(
    opened: (socket: Socket, connection: Accepted) => void,
    kept: Bounds,
    open: Set<Wire>,
): SocketHandler {
    const wires = new WeakMap<Socket, Wire>();
    return {
        close: (socket) => {
            const wire = wires.get(socket);
            if (wire !== undefined) {
                over(wire);
                open.delete(wire);
            }
        },
        data: (socket, chunk) => {
            received(socket, wires.get(socket), chunk);
        },
        drain: (socket) => {
            const wire = wires.get(socket);
            if (wire !== undefined) {
                flushed(socket, wire);
            }
        },
        end: (socket) => {
            ended(wires.get(socket));
        },
        error: (socket) => {
            ended(wires.get(socket));
        },
        open: (socket) => {
            const wire: Wire = {
                chunks: [],
                closing: false,
                drains: new Drains(),
                ended: false,
                held: 0,
                lingering: undefined,
                paused: false,
                pending: [],
                settled: Promise.withResolvers<undefined>(),
                waiting: undefined,
            };
            wires.set(socket, wire);
            open.add(wire);
            opened(socket, accepted(socket, wire, kept));
        },
    };
}

// value: the end of every connection closed with bytes still waiting: each settles once they are handed to the
// system, or once it is cut, its linger passed.
async function drainedOf(open: ReadonlySet<Wire>): Promise<void> {
    const closing = [...open].filter((wire) => wire.closing);
    await Promise.all(
        closing.map(async (wire) => {
            await wire.settled.promise;
        }),
    );
}

function listenedOn(name: string, socket: SocketHandler): ReturnType<typeof Bun.listen> {
    return Bun.listen({ socket, unix: name });
}

// invariant: the socket is listened on at the name it is handed, as the system resolves it from the folder the process
// stands in; the runtime removes it by that name when it is let go, so the kernel binds and lets go of a bare name
// only while the process stands in the folder that holds it (`kernel.ts`). Connections are accepted in the order they
// came; one that came once the socket is let go, or that was never accepted, is closed. `left` lets it go with its
// name left where it is: it accepts nothing more and holds the process no longer, and the runtime's socket is closed
// by the process's end, since the runtime's own letting go would remove whatever has its name where the process stands.
export function listened(
    name: string,
    kept: Bounds = bounds,
): Listening & { readonly left: () => void } {
    const at: Accepting = { queue: [], stopped: false, taking: undefined };
    const open = new Set<Wire>();
    const listener = listenedOn(
        name,
        handlers(
            (socket, connection) => {
                if (at.stopped) {
                    socket.end();
                } else if (at.taking === undefined) {
                    at.queue.push(connection);
                } else {
                    at.taking(connection);
                    at.taking = undefined;
                }
            },
            kept,
            open,
        ),
    );
    return {
        accept: async () => {
            const next = at.queue.shift();
            if (next !== undefined || at.stopped) {
                return next;
            }
            return await new Promise((resolve) => {
                at.taking = resolve;
            });
        },
        drained: async () => {
            await drainedOf(open);
        },
        left: () => {
            if (retired(at)) {
                listener.unref();
            }
        },
        stop: () => {
            if (retired(at)) {
                listener.stop();
            }
        },
    };
}

// value: what a listener holds of the connections it accepts: the ones not taken yet, whether it was let go, and the
// accept that waits for the next one.
type Accepting = {
    readonly queue: Accepted[];
    stopped: boolean;
    taking: ((connection: Accepted | undefined) => void) | undefined;
};

// invariant: a listener is let go once: every connection not taken is closed, and an accept that waits answers none.
function retired(at: Accepting): boolean {
    if (at.stopped) {
        return false;
    }
    at.stopped = true;
    for (const left of at.queue.splice(0)) {
        left.close();
    }
    at.taking?.(undefined);
    at.taking = undefined;
    return true;
}
