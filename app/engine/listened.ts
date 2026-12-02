import type { Socket } from 'bun';

import type { Connection } from '@spwn/core/kernel/command/lines';

// value: one connection the engine accepted: what the wire reads and writes on it, its closing, and the socket the
// runtime handed, whose peer the kernel is asked.
export type Accepted = Connection & { readonly close: () => void; readonly raw: object };

// value: a local socket listened on: the next connection it accepted, nothing once it is let go, and its letting go.
export type Listening = {
    readonly accept: () => Promise<Accepted | undefined>;
    readonly stop: () => void;
};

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

function ended(wire: Wire): void {
    wire.ended = true;
    const waiting = wire.waiting;
    wire.waiting = undefined;
    waiting?.(undefined);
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

// invariant: the socket is listened on at the name it is handed, as the system resolves it from the folder the process
// stands in; the runtime removes it by that name when it is let go, so the engine binds a bare name in the folder it
// holds and never leaves it while it listens. Connections are accepted in the order they came, each read a chunk at a
// time and nothing once its other end is gone.
export function listened(name: string): Listening {
    const wires = new WeakMap<Socket, Wire>();
    const queue: Accepted[] = [];
    let taking: ((connection: Accepted | undefined) => void) | undefined;
    let stopped = false;
    const wireOf = (socket: Socket): Wire | undefined => wires.get(socket);
    const listener = Bun.listen({
        socket: {
            close: (socket) => {
                const wire = wireOf(socket);
                if (wire !== undefined) {
                    ended(wire);
                }
            },
            data: (socket, chunk) => {
                const wire = wireOf(socket);
                if (wire === undefined) {
                    return;
                }
                const waiting = wire.waiting;
                wire.waiting = undefined;
                if (waiting === undefined) {
                    wire.chunks.push(new Uint8Array(chunk));
                } else {
                    waiting(new Uint8Array(chunk));
                }
            },
            drain: (socket) => {
                const wire = wireOf(socket);
                if (wire !== undefined) {
                    flushed(socket, wire);
                }
            },
            end: (socket) => {
                const wire = wireOf(socket);
                if (wire !== undefined) {
                    ended(wire);
                }
            },
            error: (socket) => {
                const wire = wireOf(socket);
                if (wire !== undefined) {
                    ended(wire);
                }
            },
            open: (socket) => {
                const wire: Wire = { chunks: [], closing: false, ended: false, pending: [], waiting: undefined };
                wires.set(socket, wire);
                const connection = accepted(socket, wire);
                const waiting = taking;
                taking = undefined;
                if (stopped) {
                    socket.end();
                } else if (waiting === undefined) {
                    queue.push(connection);
                } else {
                    waiting(connection);
                }
            },
        },
        unix: name,
    });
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
        stop: () => {
            if (stopped) {
                return;
            }
            stopped = true;
            listener.stop();
            for (const left of queue.splice(0)) {
                left.close();
            }
            const waiting = taking;
            taking = undefined;
            waiting?.(undefined);
        },
    };
}
