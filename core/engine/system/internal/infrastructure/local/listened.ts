import type { Socket as Raw, SocketHandler } from 'bun';

import type { Connection as Accepted, Listener as Listening } from '../../../contract/kernel.ts';

type Socket = Raw<unknown>;

type Wire = {
    readonly chunks: Uint8Array[];
    closing: boolean;
    ended: boolean;
    readonly pending: Uint8Array[];
    waiting: ((chunk: Uint8Array | undefined) => void) | undefined;
};

// invariant: what the runtime could not write at once is kept, in order, and written when the socket drains; a
// connection closed while bytes wait is ended once they are written, so an answer is never cut.
function flushed(socket: Socket, wire: Wire): void {
    for (let head = wire.pending[0]; head !== undefined; head = wire.pending[0]) {
        const wrote = socket.write(head);
        if (wrote < 0) {
            wire.pending.length = 0;
            break;
        }
        if (wrote < head.length) {
            wire.pending[0] = head.subarray(wrote);
            return;
        }
        wire.pending.shift();
    }
    if (wire.closing) {
        socket.end();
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

function received(wire: undefined | Wire, chunk: Uint8Array): void {
    if (wire === undefined) {
        return;
    }
    const { waiting } = wire;
    wire.waiting = undefined;
    if (waiting === undefined) {
        wire.chunks.push(new Uint8Array(chunk));
    } else {
        waiting(new Uint8Array(chunk));
    }
}

function accepted(socket: Socket, wire: Wire): Accepted {
    return {
        close: () => {
            if (!wire.closing) {
                wire.closing = true;
                flushed(socket, wire);
            }
        },
        raw: socket,
        read: async () => {
            const chunk = wire.chunks.shift();
            if (chunk !== undefined || wire.ended) {
                return chunk;
            }
            return await new Promise((resolve) => {
                wire.waiting = resolve;
            });
        },
        write: (bytes) => {
            if (wire.closing || wire.ended) {
                return;
            }
            wire.pending.push(bytes);
            if (wire.pending.length === 1) {
                flushed(socket, wire);
            }
        },
    };
}

// value: what the runtime is told to do with each connection: each opened one handed to `opened` as the wire reads it.
function handlers(opened: (socket: Socket, connection: Accepted) => void): SocketHandler {
    const wires = new WeakMap<Socket, Wire>();
    return {
        close: (socket) => {
            ended(wires.get(socket));
        },
        data: (socket, chunk) => {
            received(wires.get(socket), chunk);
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
                ended: false,
                pending: [],
                waiting: undefined,
            };
            wires.set(socket, wire);
            opened(socket, accepted(socket, wire));
        },
    };
}

// invariant: the socket is listened on at the name it is handed, as the system resolves it from the folder the process
// stands in; the runtime removes it by that name when it is let go, so the kernel binds and lets go of a bare name
// only while the process stands in the folder that holds it (`kernel.ts`). Connections are accepted in the order they
// came; one that came once the socket is let go, or that was never accepted, is closed. `left` lets it go with its
// name left where it is: it accepts nothing more and holds the process no longer, and the runtime's socket is closed
// by the process's end, since the runtime's own letting go would remove whatever has its name where the process stands.
export function listened(name: string): Listening & { readonly left: () => void } {
    const queue: Accepted[] = [];
    let taking: ((connection: Accepted | undefined) => void) | undefined;
    let stopped = false;
    const listener = Bun.listen({
        socket: handlers((socket, connection) => {
            const waiting = taking;
            taking = undefined;
            if (stopped) {
                socket.end();
            } else if (waiting === undefined) {
                queue.push(connection);
            } else {
                waiting(connection);
            }
        }),
        unix: name,
    });
    const retired = (): boolean => {
        if (stopped) {
            return false;
        }
        stopped = true;
        for (const left of queue.splice(0)) {
            left.close();
        }
        const waiting = taking;
        taking = undefined;
        waiting?.(undefined);
        return true;
    };
    return {
        accept: async () => {
            const next = queue.shift();
            if (next !== undefined || stopped) {
                return next;
            }
            return await new Promise((resolve) => {
                taking = resolve;
            });
        },
        left: () => {
            if (retired()) {
                listener.unref();
            }
        },
        stop: () => {
            if (retired()) {
                listener.stop();
            }
        },
    };
}
