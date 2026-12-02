import { refuse, RefusalError } from '../fs/refusal.ts';
import { entry } from '../kernel/checks.ts';
import type { Doorway } from '../kernel/way.ts';
import { unproven } from './table.ts';
import type { Processes } from './table.ts';

// value: one connection accepted, as the kernel's contract says it: nothing is read from a dialler that sends
// nothing, its end once the dialler hangs up, and the dialler's user as its peer.
export interface Connection {
    readonly close: () => void;
    readonly raw: object;
    readonly read: () => Promise<Uint8Array | undefined>;
    readonly write: (bytes: Uint8Array) => void;
}

// value: a socket listened on, as the kernel's contract says it.
export interface Listener {
    readonly accept: () => Promise<Connection | undefined>;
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
            raw: { peer: uid },
            read: async () => {
                if (ended) {
                    return nothing;
                }
                const { promise, resolve } = Promise.withResolvers<Uint8Array | undefined>();
                waiting = resolve;
                return await promise;
            },
            write: (bytes: Uint8Array): void => {
                if (!ended) {
                    sent.push(bytes);
                }
            },
        },
        hangup,
    };
}

// invariant: a socket is bound at a bare name in the folder `dir` holds, at the mode it is given whatever the mask; a
// name anything holds is in use; a folder its user may not search or write is refused as no case has proven. Its
// letting go takes its name away from that folder, whatever holds it then, and accepts nothing more; a folder it can
// no longer reach keeps the name.
export function listened(
    way: Doorway,
    sockets: Sockets,
    processes: Processes,
    at: { readonly dir: number; readonly mode: number; readonly name: string },
): Listener {
    const name = entry(at.name);
    const { actor, descriptors, files } = way;
    const folder = descriptors.folder(at.dir);
    if (!files.may(folder, actor, 1) || !files.may(folder, actor, 2)) {
        unproven('a listen in a folder its user may not search and write');
    }
    if (files.entry(folder, name) !== undefined) {
        processes.took('listen/EADDRINUSE');
        refuse('EADDRINUSE');
    }
    const owner = descriptors.owner(folder, actor);
    const inode = files.made('socket', at.mode % 0o1000, owner, folder);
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

function letGo(way: Doorway, folder: number, name: string): void {
    const { actor, files } = way;
    const held = files.entry(folder, name);
    if (held === undefined || !files.may(folder, actor, 1) || !files.may(folder, actor, 2)) {
        return;
    }
    if (files.inode(held).kind === 'folder') {
        return;
    }
    files.drop(folder, name);
    files.unnamed(held);
}

// invariant: a path from the root is dialled: nothing at it is absent, a socket listened on is connected and its
// listener handed the connection; anything else no case has proven is refused.
export function dialled(
    way: Doorway,
    sockets: Sockets,
    processes: Processes,
    path: string,
): { readonly end: () => void } {
    if (!path.startsWith('/')) {
        unproven('a dial of a path not from the root');
    }
    const { actor, files } = way;
    let inode: number;
    try {
        ({ inode } = files.walk(files.state.root, path, true, actor));
    } catch (error) {
        if (error instanceof RefusalError && error.errno === 'ENOENT') {
            processes.took('dial/ENOENT');
            throw error;
        }
        throw error instanceof RefusalError ? unproven(`a dial refused ${error.errno}`) : error;
    }
    const take = sockets.taker(inode);
    if (files.inode(inode).kind !== 'socket' || take === undefined || !files.may(inode, actor, 2)) {
        unproven('a dial of a file that is no socket listened on, or one its user may not write');
    }
    const { connection, hangup } = connected(actor.uid);
    take(connection);
    processes.took('dial/accepted');
    return { end: hangup };
}
