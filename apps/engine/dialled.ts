import type { Dialled } from '@spwn/core/kernel/command/lines';
import { dirname } from 'node:path';

type Wire = {
    readonly chunks: Uint8Array[];
    ended: boolean;
    readonly unsent: Uint8Array[];
    waiting: ((chunk: Uint8Array | undefined) => void) | undefined;
};

// invariant: the runtime takes of a write what the system has room for, and says how much; the rest is kept, in order,
// and written as the socket drains, so a long request arrives whole.
function flushed(socket: { readonly write: (bytes: Uint8Array) => number }, wire: Wire): void {
    for (let head = wire.unsent[0]; head !== undefined; head = wire.unsent[0]) {
        const wrote = socket.write(head);
        if (wrote < 0) {
            wire.unsent.length = 0;
            return;
        }
        if (wrote < head.length) {
            wire.unsent[0] = head.subarray(wrote);
            return;
        }
        wire.unsent.shift();
    }
}

function ended(wire: Wire): void {
    wire.ended = true;
    const { waiting } = wire;
    wire.waiting = undefined;
    waiting?.(undefined);
}

// invariant: a connection to the engine's socket is read a chunk at a time, in order, and nothing once the engine has
// closed it; what is written is sent whole, in order. Closed, it sends nothing more.
export async function dialled(path: string): Promise<Dialled> {
    const wire: Wire = { chunks: [], ended: false, unsent: [], waiting: undefined };
    const socket = await Bun.connect({
        socket: {
            close: () => {
                ended(wire);
            },
            data: (_socket, chunk) => {
                const { waiting } = wire;
                wire.waiting = undefined;
                if (waiting === undefined) {
                    wire.chunks.push(new Uint8Array(chunk));
                } else {
                    waiting(new Uint8Array(chunk));
                }
            },
            drain: (one) => {
                flushed(one, wire);
            },
            end: () => {
                ended(wire);
            },
            error: () => {
                ended(wire);
            },
        },
        unix: path,
    });
    return {
        close: () => {
            wire.unsent.length = 0;
            socket.end();
        },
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
            wire.unsent.push(bytes);
            if (wire.unsent.length === 1) {
                flushed(socket, wire);
            }
        },
    };
}

// value: what the system says of a file read with no link followed: its kind, its mode and its user.
export type Looked = {
    readonly kind: 'file' | 'folder' | 'link' | 'other' | 'socket';
    readonly mode: number;
    readonly uid: number;
};

// value: a file looked at with no link followed, none when nothing is at its path.
export type Look = (path: string) => Promise<Looked | undefined>;

// value: the nine bits of permission of the folder the engine keeps its socket in, its user's alone, the low nine bits
// of a mode, read as the rest of its division by 0o1000.
const closedToOthers = 0o700;

// invariant: the engine's socket is trusted only when it is a socket, not a link, of the user the asker runs as, in a
// folder of that user, not a link, closed to others: what any other user could have put there, or could replace, is no
// engine of his, and is never dialled.
export async function trusted(path: string, look: Look, uid: number): Promise<boolean> {
    const [socket, folder] = await Promise.all([look(path), look(dirname(path))]);
    return (
        socket?.kind === 'socket' &&
        socket.uid === uid &&
        folder?.kind === 'folder' &&
        folder.uid === uid &&
        folder.mode % 0o1000 === closedToOthers
    );
}
