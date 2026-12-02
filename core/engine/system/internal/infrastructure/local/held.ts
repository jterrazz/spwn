import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync } from 'node:fs';
import type { BigIntStats } from 'node:fs';
import { dirname } from 'node:path';

import type { Held, Identity, Locked } from '../../../contract/local.ts';
import type { Door } from './door.ts';
import { code } from './placed.ts';

// invariant: the folder of the engine's state is judged from the home down before anything is made or loaded in it:
// each folder on the way is the user's or root's, no link, and no one else may write in it, so that no other user
// can move the folder of the state, or the door loaded from it, while the engine holds it. The home is judged too;
// what is above the home is the system's.

const user = process.getuid?.() ?? -1;

function described(path: string): BigIntStats | string | undefined {
    try {
        return lstatSync(path, { bigint: true, throwIfNoEntry: false });
    } catch (error) {
        return `refused: ${path} cannot be read: ${code(error)}`;
    }
}

function said(path: string, what: string): string {
    return `refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${path} ${what}`;
}

export function judged(path: string, stat: BigIntStats): string | undefined {
    const mode = Number(stat.mode % 0o1000n);
    const owner = Number(stat.uid);
    if (stat.isSymbolicLink()) {
        return said(path, 'is a link');
    }
    if (!stat.isDirectory()) {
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
export function made(path: string): BigIntStats | string {
    try {
        mkdirSync(path, { mode: 0o700 });
    } catch (error) {
        if (code(error) !== 'EEXIST') {
            return `refused: ${path} could not be made: ${code(error)}`;
        }
    }
    return described(path) ?? `refused: ${path} could not be made: ENOENT`;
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
export function trusted(state: string, home: string): string | undefined {
    const path = steps(state, home);
    if (path === undefined) {
        return `refused: the engine's state is held in its home, and ${state} is not under ${home}`;
    }
    for (const at of path) {
        const stat = described(at) ?? made(at);
        if (typeof stat === 'string') {
            return stat;
        }
        const refused = at === state ? undefined : judged(at, stat);
        if (refused !== undefined) {
            return refused;
        }
    }
    return undefined;
}

function opened(state: string): number | string {
    const refused = (what: string): string =>
        `refused: the engine works in a folder of its user's alone, at mode 0700, and ${state} ${what}`;
    let fd = -1;
    try {
        fd = openSync(state, constants.O_RDONLY + constants.O_DIRECTORY + constants.O_NOFOLLOW);
        const stat = fstatSync(fd, { bigint: true });
        const mode = Number(stat.mode % 0o1000n);
        if (Number(stat.uid) !== user) {
            closeSync(fd);
            return refused(`is owned by user ${String(stat.uid)}`);
        }
        if (mode !== 0o700) {
            closeSync(fd);
            return refused(`is open to others, mode ${mode.toString(8).padStart(4, '0')}`);
        }
        return fd;
    } catch (error) {
        const why = code(error);
        return why === 'ELOOP' || why === 'ENOTDIR'
            ? refused('is a link, or no folder')
            : refused(`cannot be opened: ${why}`);
    }
}

// value: the kind of a file, its mode with the bits of its permissions and of its special bits taken away.
function kind(mode: number): number {
    return mode - (mode % 0o1_0000);
}

function identity(stat: { readonly dev: bigint; readonly ino: bigint }): Identity {
    return { dev: stat.dev, ino: stat.ino };
}

// value: what a path leads to, read with no link followed at its end; nothing when nothing is there or it cannot be
// read.
function identified(path: string): Identity | undefined {
    const stat = described(path);
    return typeof stat === 'object' ? identity(stat) : undefined;
}

// value: whether a name of the folder still leads to the file read, with no link followed.
function still(door: Door, folder: number, name: string, stat: Identity): boolean {
    const named = door.fstatat(folder, name, door.constants.AT_SYMLINK_NOFOLLOW);
    return 'value' in named && named.value.dev === stat.dev && named.value.ino === stat.ino;
}

// invariant: the lock is a file of the folder opened through its descriptor, made at 0600 when it is not there and
// never through a link, and taken only when it is a regular file of its user's with one name; it is taken exclusive
// without waiting, so a second engine is told `busy` at once, and its descriptor is held until it is let go. Once
// taken, the name must still lead to the file locked: a name swapped during the take is refused, the lock let go.
function locked(door: Door, folder: number, state: string, name: string): Locked {
    const { constants: numbers } = door;
    const told = door.openat(
        folder,
        name,
        numbers.O_RDWR + numbers.O_CREAT + numbers.O_NOFOLLOW,
        0o600,
    );
    if ('errno' in told) {
        return {
            refused:
                told.errno === numbers.ELOOP
                    ? `refused: ${state}/${name} is a link`
                    : `refused: ${state}/${name} cannot be opened: errno ${String(told.errno)}`,
        };
    }
    const fd = told.value;
    const shut = (): void => {
        try {
            closeSync(fd);
        } catch {
            return;
        }
    };
    let stat: BigIntStats | undefined;
    try {
        stat = fstatSync(fd, { bigint: true });
    } catch {
        stat = undefined;
    }
    if (stat === undefined || !stat.isFile() || Number(stat.uid) !== user || stat.nlink !== 1n) {
        shut();
        return { refused: `refused: ${state}/${name} is not a lock of its own` };
    }
    const taken = door.flock(fd, numbers.LOCK_EX + numbers.LOCK_NB);
    if ('errno' in taken) {
        shut();
        return taken.errno === numbers.EWOULDBLOCK
            ? { busy: true }
            : {
                  refused: `refused: ${state}/${name} cannot be locked: errno ${String(taken.errno)}`,
              };
    }
    const release = (): void => {
        door.flock(fd, numbers.LOCK_UN);
        shut();
    };
    if (!still(door, folder, name, stat)) {
        release();
        return { refused: `refused: ${state}/${name} was swapped while it was taken` };
    }
    return { release };
}

// value: the folder of the state opened with no link followed, its user's alone at 0700, and held by its descriptor
// for every verb the socket needs; or the sentence that refuses it.
export function held(door: Door, state: string): Held | string {
    const fd = opened(state);
    if (typeof fd === 'string') {
        return fd;
    }
    const { constants: numbers } = door;
    return {
        at: (path: string) => identified(path),
        close: () => {
            try {
                closeSync(fd);
            } catch {
                return;
            }
        },
        enter: () => {
            const told = door.fchdir(fd);
            return 'errno' in told
                ? `refused: the engine could not move into ${state}: errno ${String(told.errno)}`
                : undefined;
        },
        lock: (name) => locked(door, fd, state, name),
        remove: (name) => {
            door.unlinkat(fd, name, 0);
        },
        socket: (name) => {
            const told = door.fstatat(fd, name, numbers.AT_SYMLINK_NOFOLLOW);
            return 'value' in told && kind(told.value.mode) === numbers.S_IFSOCK
                ? identity(told.value)
                : undefined;
        },
    };
}
