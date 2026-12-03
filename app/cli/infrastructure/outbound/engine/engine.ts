import { Program } from '@spwn/core/kernel/command/command';
import type { Dialled } from '@spwn/core/kernel/command/lines';
import { remote } from '@spwn/core/kernel/command/wire';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { dirname } from 'node:path';

import { closed } from '../../../application/gateway/engine.ts';
import type { Answer, Engine } from '../../../application/gateway/engine.ts';

type Wire = {
    readonly chunks: Uint8Array[];
    ended: boolean;
    waiting: ((chunk: Uint8Array | undefined) => void) | undefined;
};

function ended(wire: Wire): void {
    wire.ended = true;
    const { waiting } = wire;
    wire.waiting = undefined;
    waiting?.(undefined);
}

// invariant: a connection to the engine's socket is read a chunk at a time, in order, and nothing once the engine has
// closed it; what is written is handed to the runtime whole, which keeps what it could not write at once.
async function dialled(path: string): Promise<Dialled> {
    const wire: Wire = { chunks: [], ended: false, waiting: undefined };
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
            socket.write(bytes);
        },
    };
}

// value: how long the dial that asks whether the engine is open may take, the Go's `net.DialTimeout` of one second.
export const dialBound = 1000;

type Dial = (path: string) => Promise<{ readonly close: () => void }>;

// value: the wait of the dial's bound, handed by the composition root, which ends at once when its signal is aborted.
export type Bound = (cancelled: AbortSignal) => Promise<void>;

async function opened(path: string, dial: Dial): Promise<boolean> {
    try {
        const connection = await dial(path);
        connection.close();
        return true;
    } catch {
        return false;
    }
}

async function late(bound: Bound, cancelled: AbortSignal): Promise<boolean> {
    await bound(cancelled);
    return false;
}

// invariant: the engine is open when a dial to its socket opens within the bound; a dial that fails, or does not end
// within it, finds Spwn closed. A connection that opens late is still closed. The bound's wait is let go once the
// answer is known, so no timer outlives the question.
export async function reached(path: string, bound: Bound, dial: Dial = dialled): Promise<boolean> {
    if (path === '') {
        return false;
    }
    const answered = new AbortController();
    try {
        return await Promise.race([opened(path, dial), late(bound, answered.signal)]);
    } finally {
        answered.abort();
    }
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

// invariant: the engine's socket is trusted only when it is a socket, not a link, of the user the command line runs
// as, in a folder of that user, not a link, closed to others: what any other user could have put there, or could
// replace, is no engine of his, and is never dialled.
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

// value: the engine as the command line reaches it: the program it composed, for the declaration of each call, the
// socket the engine answers on, the dial that opens a connection to it, and how its socket and folder are looked at
// for the user the command line runs as.
export class Socket implements Engine {
    readonly bound: Bound;
    readonly dial: (path: string) => Promise<Dialled>;
    readonly look: Look;
    readonly path: string;
    readonly program: Program;
    readonly uid: number;

    constructor(socket: {
        readonly bound: Bound;
        readonly dial?: (path: string) => Promise<Dialled>;
        readonly look: Look;
        readonly path: string;
        readonly program: Program;
        readonly uid: number;
    }) {
        this.bound = socket.bound;
        this.dial = socket.dial ?? dialled;
        this.look = socket.look;
        this.path = socket.path;
        this.program = socket.program;
        this.uid = socket.uid;
    }

    // invariant: every dial of the engine's socket, the one that asks whether it is open and the one a call crosses,
    // is made only once the socket is judged trusted; one that is not refuses as a socket nothing answers on.
    private async guarded(path: string): Promise<Dialled> {
        if (!(await trusted(path, this.look, this.uid))) {
            throw closed;
        }
        return await this.dial(path);
    }

    // invariant: every call the command line asks is answered by the engine, through its socket, under the
    // declaration the program composed here: nothing the command line runs answers a call itself. The list of every
    // command and the help of one are the words of the machinery, said here. With nothing answering on the socket, a
    // call it declares is `closed`, and the terminal never starts an engine.
    async ask(
        context: Context,
        words: readonly string[],
        each: (answer: Answer) => void,
    ): Promise<void> {
        if (
            words.length > 0 &&
            !words.includes('--help') &&
            this.names(words) &&
            !(await reached(this.path, this.bound, async (path) => await this.guarded(path)))
        ) {
            throw closed;
        }
        const asked = this.program.calls.map((handler) =>
            remote(handler.meta(), async () => await this.guarded(this.path)),
        );
        const program = new Program({
            calls: asked,
            excepted: this.program.excepted,
            name: this.program.name,
        });
        await program.answer(context, words, each);
    }

    // value: whether the words name a call the program declares: the command line knows it from its own table, so a
    // command no call answers is unknown whether the engine is open or not.
    private names(words: readonly string[]): boolean {
        const [, found] = this.program.named(words);
        return found;
    }
}
