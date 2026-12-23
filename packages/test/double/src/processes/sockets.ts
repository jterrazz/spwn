import { RefusalError, refuse } from '../fs/refusal.ts';
import { placeOf } from '../kernel/boot.ts';
import { entry } from '../kernel/checks.ts';
import type { Doorway } from '../kernel/way.ts';
import { refused } from './table.ts';
import type { Processes } from './table.ts';

// value: one connection accepted, as the kernel's contract says it: nothing is read from a dialler that sends
// nothing, its end once the dialler hangs up, and the dialler's user as its peer.
export interface Connection {
    readonly close: () => void;
    readonly cut: () => void;
    readonly raw: object;
    readonly read: () => Promise<Uint8Array | undefined>;
    readonly settled: () => Promise<void>;
    readonly waiting: () => number;
    readonly write: (bytes: Uint8Array) => void;
}

// value: a socket listened on, as the kernel's contract says it: a connection of the double hands its bytes at once,
// so its draining has nothing to wait for.
export interface Listener {
    readonly accept: () => Promise<Connection | undefined>;
    readonly drained: () => Promise<void>;
    readonly stop: () => void;
}

// value: the listeners of one machine, by the file each is bound at.
export class Sockets {
    readonly #bound = new Map<number, (connection: Connection) => void>();

    bind(inode: number, take: (connection: Connection) => void): void {
        this.#bound.set(inode, take);
    }

    unbind(inode: number): void {
        this.#bound.delete(inode);
    }

    taker(inode: number): ((connection: Connection) => void) | undefined {
        return this.#bound.get(inode);
    }
}

const nothing: Uint8Array | undefined = undefined;

// value: the longest path from the root a socket is listened at, below the 104 bytes macOS gives a socket's address.
const socketPath = 100;

// value: the most a listener writes to a dialler that reads nothing, below a socket's buffer on either system.
const unreadMost = 65_536;

// value: a connection whose dialler sends nothing: it reads its end once the dialler hangs up, and what is written to
// it waits for a dialler that reads nothing.
function connected(uid: number): { readonly connection: Connection; readonly hangup: () => void } {
    const sent: Uint8Array[] = [];
    let ended = false;
    let waiting: ((chunk: Uint8Array | undefined) => void) | undefined;
    const hangup = (): void => {
        ended = true;
        const told = waiting;
        waiting = undefined;
        told?.(undefined);
    };
    return {
        connection: {
            close: hangup,
            cut: hangup,
            raw: { peer: uid },
            read: async () => {
                if (ended) {
                    return nothing;
                }
                const { promise, resolve } = Promise.withResolvers<Uint8Array | undefined>();
                waiting = resolve;
                return await promise;
            },
            settled: async () => {
                await Promise.resolve();
            },
            waiting: () => 0,
            write: (bytes: Uint8Array): void => {
                if (ended) {
                    refused('a write to a connection its dialler hung up');
                }
                sent.push(bytes);
                if (sent.reduce((all, each) => all + each.length, 0) > unreadMost) {
                    refused('a write past 64 KiB to a dialler that reads nothing');
                }
            },
        },
        hangup,
    };
}

// invariant: a socket is listened on in a folder its user may search and write, not taken away, at a mode of the nine
// permission bits and a path of at most 100 bytes; a name a file or a socket holds is in use; anything else no case
// proves.
function listenable(way: Doorway, processes: Processes, folder: number, at: Listening): void {
    const { actor, files } = way;
    const name = entry(at.name);
    if (!files.may(folder, actor, 1) || !files.may(folder, actor, 2)) {
        refused('a listen in a folder its user may not search and write');
    }
    if (!Number.isInteger(at.mode) || at.mode < 0 || at.mode >= 0o1000) {
        refused(`a listen at the mode ${String(at.mode)}`);
    }
    if (files.inode(folder).removed || `${placeOf(files, folder)}/${name}`.length > socketPath) {
        refused('a listen in a folder taken away, or at a path past 100 bytes');
    }
    const taken = files.entry(folder, name);
    if (taken !== undefined) {
        if (files.inode(taken).kind !== 'socket' && files.inode(taken).kind !== 'file') {
            refused('a listen at a name a folder, a link or a pipe holds');
        }
        processes.took('listen/EADDRINUSE');
        refuse('EADDRINUSE');
    }
}

interface Listening {
    readonly dir: number;
    readonly mode: number;
    readonly name: string;
}

// invariant: a socket is bound at a bare name in the folder `dir` holds, at the mode it is given whatever the mask. Its
// letting go takes its name away from that folder, whatever file holds it then, and accepts nothing more.
export function listened(
    way: Doorway,
    sockets: Sockets,
    processes: Processes,
    at: Listening,
): Listener {
    const name = entry(at.name);
    const { actor, descriptors, files } = way;
    const folder = descriptors.folder(at.dir);
    listenable(way, processes, folder, at);
    const owner = descriptors.owner(folder, actor);
    const inode = files.made('socket', at.mode, owner, folder);
    files.add(folder, name, inode);
    processes.took('listen/bound');
    const queue: Connection[] = [];
    let taking: ((connection: Connection | undefined) => void) | undefined;
    let stopped = false;
    sockets.bind(inode, (connection) => {
        const waiting = taking;
        taking = undefined;
        if (waiting === undefined) {
            queue.push(connection);
        } else {
            waiting(connection);
        }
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
        drained: async () => {
            await Promise.resolve();
        },
        stop: () => {
            if (stopped) {
                return;
            }
            stopped = true;
            sockets.unbind(inode);
            for (const left of queue.splice(0)) {
                left.close();
            }
            const waiting = taking;
            taking = undefined;
            waiting?.(undefined);
            letGo(way, folder, name);
        },
    };
}

// invariant: a listener let go takes away whatever file holds its name then, as the runtime unlinks it; a folder its
// user can no longer search and write, or a folder at the name, no case proves.
function letGo(way: Doorway, folder: number, name: string): void {
    const { actor, files } = way;
    if (!files.may(folder, actor, 1) || !files.may(folder, actor, 2)) {
        refused('a listener let go in a folder its user may no longer search and write');
    }
    const held = files.entry(folder, name);
    if (held === undefined) {
        return;
    }
    if (files.inode(held).kind === 'folder') {
        refused('a listener let go whose name a folder holds');
    }
    files.drop(folder, name);
    files.unnamed(held);
}

// invariant: nothing is at a path only under a folder whose files the machine holds, its account's; under a folder made
// for root on the way to a laid one, the real system may hold a socket, so the dial is refused.
function heldAbove(way: Doorway, path: string): void {
    const { actor, files } = way;
    try {
        const { folder } = files.parentOf(files.state.root, path, actor);
        if (files.inode(folder).uid !== 0) {
            return;
        }
    } catch (error) {
        if (!(error instanceof RefusalError)) {
            throw error;
        }
    }
    refused(`a dial of ${path}, under a folder whose files the machine does not hold`);
}

// invariant: a path from the root is dialled: nothing at it under a folder the machine holds is absent, a socket listened on is connected and its
// listener handed the connection; anything else no case has proven is refused.
export function dialled(
    way: Doorway,
    sockets: Sockets,
    processes: Processes,
    path: string,
): { readonly end: () => void } {
    if (!path.startsWith('/')) {
        refused('a dial of a path not from the root');
    }
    const { actor, files } = way;
    let inode: number;
    try {
        ({ inode } = files.walk(files.state.root, path, true, actor));
    } catch (error) {
        if (error instanceof RefusalError && error.errno === 'ENOENT') {
            heldAbove(way, path);
            processes.took('dial/ENOENT');
            throw error;
        }
        throw error instanceof RefusalError ? refused(`a dial refused ${error.errno}`) : error;
    }
    const take = sockets.taker(inode);
    if (files.inode(inode).kind !== 'socket' || take === undefined || !files.may(inode, actor, 2)) {
        refused('a dial of a file that is no socket listened on, or one its user may not write');
    }
    const { connection, hangup } = connected(actor.uid);
    take(connection);
    processes.took('dial/accepted');
    return { end: hangup };
}
