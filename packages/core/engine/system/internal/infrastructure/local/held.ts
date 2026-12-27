import { dirname } from 'node:path';

import { failed } from '../../../contract/errors.ts';
import type { Described, Door, Kernel, Stat } from '../../../contract/kernel.ts';
import type { Held, Identity } from '../../../contract/local.ts';
import { fault, noFolder, unowned } from './alone.ts';
import { locked, shared } from './locking.ts';
import { within } from './within.ts';

// invariant: the folder of the engine's state is judged from the home down before anything is made or loaded in it:
// each folder on the way is the user's or root's, no link, and no one else may write in it, so that no other user
// can move the folder of the state, or the door loaded from it, while the engine holds it. The home is judged too;
// what is above the home is the system's.

async function described(kernel: Kernel, path: string): Promise<Described | string | undefined> {
    const told = await kernel.boot.lstat(path);
    if ('value' in told) {
        return told.value;
    }
    const why = kernel.named(told.errno);
    return why === 'ENOENT' ? undefined : `${path} cannot be read: ${why}`;
}

function said(path: string, what: string): string {
    return `${path} ${what}: every folder the engine's lies in must be yours or root's, and no one else may write in it`;
}

export function judged(user: number, path: string, stat: Described): string | undefined {
    const mode = stat.mode % 0o1000;
    const owner = stat.uid;
    if (stat.kind === 'link') {
        return said(path, 'is a link');
    }
    if (stat.kind !== 'folder') {
        return said(path, 'is no folder');
    }
    if (owner !== user && owner !== 0) {
        return said(path, `is owned by user ${String(owner)}`);
    }
    return Math.floor(mode / 0o20) % 2 === 0 && Math.floor(mode / 0o2) % 2 === 0
        ? undefined
        : said(path, `may be written by others, mode ${mode.toString(8).padStart(4, '0')}`);
}

// invariant: a folder made at 0700, or found made by a start beside this one, is read again and judged like any other.
export async function made(kernel: Kernel, path: string): Promise<Described | string> {
    const told = await kernel.boot.mkdir(path, 0o700);
    if ('errno' in told && kernel.named(told.errno) !== 'EEXIST') {
        return `${path} could not be made: ${kernel.named(told.errno)}`;
    }
    return (await described(kernel, path)) ?? `${path} could not be made: ENOENT`;
}

// value: the folders from the home down to the folder of the state, the home first.
function steps(state: string, home: string): readonly string[] | undefined {
    if (!state.startsWith(`${home}/`) || home === '' || !home.startsWith('/')) {
        return undefined;
    }
    const below: string[] = [];
    for (let at = state; at !== home; at = dirname(at)) {
        below.unshift(at);
    }
    return [home, ...below];
}

// value: nothing once every folder from the home to the folder of the state is judged, the ones missing made first,
// each at 0700; else the sentence that refuses the start, and nothing is made below the folder it names.
export async function trusted(
    kernel: Kernel,
    state: string,
    home: string,
): Promise<string | undefined> {
    const told = await walked(kernel, { home, making: true, state });
    return told === false ? undefined : told;
}

// value: whether the folders from the home to the folder of the state stand and are judged, none made, or why not.
export async function found(
    kernel: Kernel,
    state: string,
    home: string,
): Promise<boolean | string> {
    return (await walked(kernel, { home, making: false, state })) ?? true;
}

// value: nothing once every folder from the home to the folder of the state is judged, each missing made first at 0700
// when `making`; false at the first missing when not, and nothing is made; else the sentence that refuses.
async function walked(
    kernel: Kernel,
    where: { readonly home: string; readonly making: boolean; readonly state: string },
): Promise<false | string | undefined> {
    const { home, making, state } = where;
    const path = steps(state, home);
    if (path === undefined) {
        return `the engine's state is held in its home, and ${state} is not under ${home}`;
    }
    for (const at of path) {
        const stood = await described(kernel, at);
        if (stood === undefined && !making) {
            return false;
        }
        const stat = stood ?? (await made(kernel, at));
        if (typeof stat === 'string') {
            return stat;
        }
        const refused = at === state ? undefined : judged(kernel.self.uid, at, stat);
        if (refused !== undefined) {
            return refused;
        }
    }
    return undefined;
}

// value: what its owner or its mode says of a folder that does not open, none when they say nothing.
async function closed(kernel: Kernel, state: string): Promise<string | undefined> {
    const told = await kernel.boot.lstat(state);
    return 'errno' in told ? undefined : fault(told.value, kernel.self.uid);
}

export async function opened(kernel: Kernel, state: string): Promise<number | string> {
    const refused = (what: string): string => unowned(state, what);
    const told = await kernel.boot.openFolder(state);
    if ('errno' in told) {
        const why = kernel.named(told.errno);
        return why === 'ELOOP' || why === 'ENOTDIR'
            ? refused(noFolder)
            : refused((await closed(kernel, state)) ?? `cannot be opened: ${why}`);
    }
    const fd = told.value;
    const stat = await kernel.boot.fstat(fd);
    if ('errno' in stat) {
        await kernel.boot.close(fd);
        return refused(`cannot be opened: ${kernel.named(stat.errno)}`);
    }
    const why = fault(stat.value, kernel.self.uid);
    if (why !== undefined) {
        await kernel.boot.close(fd);
        return refused(why);
    }
    return fd;
}

function identity(stat: { readonly dev: bigint; readonly ino: bigint }): Identity {
    return { dev: stat.dev, ino: stat.ino };
}

// value: what a path leads to, read with no link followed at its end; nothing when nothing is there or it cannot be
// read.
async function identified(kernel: Kernel, path: string): Promise<Identity | undefined> {
    const told = await kernel.boot.lstat(path);
    return 'value' in told ? identity(told.value) : undefined;
}

// value: what a bare name of the folder holds, read with no link followed; nothing when nothing is there.
async function standing(
    kernel: Kernel,
    door: Door,
    where: { readonly folder: number; readonly name: string; readonly state: string },
): Promise<Stat | undefined> {
    const told = await door.fstatat(where.folder, where.name, door.constants.AT_SYMLINK_NOFOLLOW);
    if ('value' in told) {
        return told.value;
    }
    if (told.errno === door.constants.ENOENT) {
        return undefined;
    }
    throw failed.of(`${where.state}/${where.name}: ${kernel.named(told.errno)}`);
}

// invariant: a file of the folder is opened through its descriptor, made at 0600 when it is not there, never through
// a link: a link at its name is told `link` and nothing is made where it leads. It is read through the descriptor it
// was opened by, then closed.
async function madeIn(
    kernel: Kernel,
    door: Door,
    where: { readonly folder: number; readonly name: string; readonly state: string },
): Promise<'link' | Stat> {
    const { constants: numbers } = door;
    const flags = numbers.O_RDWR + numbers.O_CREAT + numbers.O_NOFOLLOW;
    const told = await door.openat(where.folder, where.name, flags, 0o600);
    if ('errno' in told) {
        if (told.errno === numbers.ELOOP) {
            return 'link';
        }
        throw failed.of(`${where.state}/${where.name}: ${kernel.named(told.errno)}`);
    }
    const stat = await kernel.boot.fstat(told.value);
    await door.close(told.value);
    if ('errno' in stat) {
        throw failed.of(`${where.state}/${where.name}: ${kernel.named(stat.errno)}`);
    }
    return stat.value;
}

// invariant: a file of the folder is renamed through its descriptor and never over anything at the new name, and the
// folder is flushed to the disk before the rename answers, so the new name outlives a crash.
async function renamedIn(
    kernel: Kernel,
    door: Door,
    where: {
        readonly folder: number;
        readonly from: string;
        readonly state: string;
        readonly to: string;
    },
): Promise<void> {
    const told = await door.renameat(
        where.folder,
        where.from,
        where.to,
        door.constants.RENAME_EXCLUSIVE,
    );
    if ('errno' in told) {
        throw failed.of(`${where.state}/${where.from}: ${kernel.named(told.errno)}`);
    }
    const synced = await kernel.boot.fsync(where.folder);
    if ('errno' in synced) {
        throw failed.of(`${where.state}: ${kernel.named(synced.errno)}`);
    }
}

// value: whether the path of the folder still leads to the folder held by its descriptor, read with no link followed.
async function stillHere(kernel: Kernel, fd: number, state: string): Promise<boolean> {
    const [kept, atPath] = [await kernel.boot.fstat(fd), await kernel.boot.lstat(state)];
    return (
        'value' in kept &&
        'value' in atPath &&
        kept.value.dev === atPath.value.dev &&
        kept.value.ino === atPath.value.ino
    );
}

// value: the folder of the state opened with no link followed, its user's alone at 0700, and held by its descriptor
// for every verb the socket and the memory need; or the sentence that refuses it.
export async function held(kernel: Kernel, door: Door, state: string): Promise<Held | string> {
    const fd = await opened(kernel, state);
    if (typeof fd === 'string') {
        return fd;
    }
    const { constants: numbers } = door;
    return {
        at: async (path: string) => await identified(kernel, path),
        close: async () => {
            await door.close(fd);
        },
        here: async () => await stillHere(kernel, fd, state),
        made: async (name) => await madeIn(kernel, door, { folder: fd, name, state }),
        names: async () => {
            const told = await door.readdir(fd);
            if ('errno' in told) {
                throw failed.of(`${state}: ${kernel.named(told.errno)}`);
            }
            return told.value;
        },
        path: state,
        stat: async (name) => await standing(kernel, door, { folder: fd, name, state }),
        listen: async (name) => {
            const told = await kernel.listen(fd, name, 0o600);
            if ('errno' in told) {
                return `${state}/${name} could not be listened on: ${kernel.named(told.errno)}`;
            }
            kernel.self.releaseAtExit({ listener: told.value });
            return told.value;
        },
        lock: async (name) => await locked(kernel, door, { folder: fd, name, state }),
        remove: async (name) => {
            await door.unlinkat(fd, name, 0);
        },
        renamed: async (from, to) => {
            await renamedIn(kernel, door, { folder: fd, from, state, to });
        },
        shared: async (name) => await shared(kernel, door, { folder: fd, name, state }),
        socket: async (name) => {
            const told = await door.fstatat(fd, name, numbers.AT_SYMLINK_NOFOLLOW);
            return 'value' in told && told.value.kind === 'socket'
                ? identity(told.value)
                : undefined;
        },
        within: async (name, making) =>
            await within(kernel, door, { folder: fd, making, name, state }),
    };
}
