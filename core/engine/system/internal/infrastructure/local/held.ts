import { dirname } from 'node:path';

import { failed } from '../../../contract/errors.ts';
import type { Described, Door, Kernel, Stat } from '../../../contract/kernel.ts';
import type { Held, Identity, Locked } from '../../../contract/local.ts';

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
    return why === 'ENOENT' ? undefined : `refused: ${path} cannot be read: ${why}`;
}

function said(path: string, what: string): string {
    return `refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${path} ${what}`;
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
        return `refused: ${path} could not be made: ${kernel.named(told.errno)}`;
    }
    return (await described(kernel, path)) ?? `refused: ${path} could not be made: ENOENT`;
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
    const path = steps(state, home);
    if (path === undefined) {
        return `refused: the engine's state is held in its home, and ${state} is not under ${home}`;
    }
    for (const at of path) {
        const stat = (await described(kernel, at)) ?? (await made(kernel, at));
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

export async function opened(kernel: Kernel, state: string): Promise<number | string> {
    const refused = (what: string): string =>
        `refused: the engine works in a folder of its user's alone, at mode 0700, and ${state} ${what}`;
    const told = await kernel.boot.openFolder(state);
    if ('errno' in told) {
        const why = kernel.named(told.errno);
        return why === 'ELOOP' || why === 'ENOTDIR'
            ? refused('is a link, or no folder')
            : refused(`cannot be opened: ${why}`);
    }
    const fd = told.value;
    const stat = await kernel.boot.fstat(fd);
    if ('errno' in stat) {
        await kernel.boot.close(fd);
        return refused(`cannot be opened: ${kernel.named(stat.errno)}`);
    }
    const mode = stat.value.mode % 0o1000;
    if (stat.value.uid !== kernel.self.uid) {
        await kernel.boot.close(fd);
        return refused(`is owned by user ${String(stat.value.uid)}`);
    }
    if (mode !== 0o700) {
        await kernel.boot.close(fd);
        return refused(`is open to others, mode ${mode.toString(8).padStart(4, '0')}`);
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

// value: whether a name of the folder still leads to the file read, with no link followed.
async function still(door: Door, folder: number, name: string, stat: Identity): Promise<boolean> {
    const named = await door.fstatat(folder, name, door.constants.AT_SYMLINK_NOFOLLOW);
    return 'value' in named && named.value.dev === stat.dev && named.value.ino === stat.ino;
}

const lockTries = 8;

// invariant: an open that makes the lock where no name was may answer ENOENT on macOS while another start makes the
// same name in the same folder; the folder is held by its descriptor and is still there, so the open is asked again, a
// bounded number of times, and only the last answer is told.
async function lockOpened(
    door: Door,
    folder: number,
    name: string,
): Promise<Awaited<ReturnType<Door['openat']>>> {
    const { constants: numbers } = door;
    const flags = numbers.O_RDWR + numbers.O_CREAT + numbers.O_NOFOLLOW;
    let told = await door.openat(folder, name, flags, 0o600);
    for (
        let tries = 1;
        tries < lockTries && 'errno' in told && told.errno === numbers.ENOENT;
        tries += 1
    ) {
        told = await door.openat(folder, name, flags, 0o600);
    }
    return told;
}

// invariant: the lock is a file of the folder opened through its descriptor, made at 0600 when it is not there and
// never through a link, and taken only when it is a regular file of its user's with one name; it is taken exclusive
// without waiting, so a second engine is told `busy` at once, and its descriptor is held until it is let go. Once
// taken, the name must still lead to the file locked, a name swapped during the take is refused and the lock let go, and
// it is handed to the kernel, which lets it go synchronously if the process exits first.
async function locked(
    kernel: Kernel,
    door: Door,
    where: { readonly folder: number; readonly name: string; readonly state: string },
): Promise<Locked> {
    const { folder, name, state } = where;
    const { constants: numbers } = door;
    const told = await lockOpened(door, folder, name);
    if ('errno' in told) {
        return {
            refused:
                told.errno === numbers.ELOOP
                    ? `refused: ${state}/${name} is a link`
                    : `refused: ${state}/${name} cannot be opened: errno ${String(told.errno)}`,
        };
    }
    const fd = told.value;
    const stat = await kernel.boot.fstat(fd);
    if (
        'errno' in stat ||
        stat.value.kind !== 'file' ||
        stat.value.uid !== kernel.self.uid ||
        stat.value.nlink !== 1
    ) {
        await door.close(fd);
        return { refused: `refused: ${state}/${name} is not a lock of its own` };
    }
    const taken = await door.flock(fd, numbers.LOCK_EX + numbers.LOCK_NB);
    if ('errno' in taken) {
        await door.close(fd);
        return taken.errno === numbers.EWOULDBLOCK
            ? { busy: true }
            : {
                  refused: `refused: ${state}/${name} cannot be locked: errno ${String(taken.errno)}`,
              };
    }
    kernel.self.releaseAtExit({ fd });
    const release = async (): Promise<void> => {
        await door.flock(fd, numbers.LOCK_UN);
        await door.close(fd);
    };
    if (!(await still(door, folder, name, stat.value))) {
        await release();
        return { refused: `refused: ${state}/${name} was swapped while it was taken` };
    }
    return { release };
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
        path: state,
        stat: async (name) => await standing(kernel, door, { folder: fd, name, state }),
        listen: async (name) => {
            const told = await kernel.listen(fd, name, 0o600);
            if ('errno' in told) {
                return `refused: ${state}/${name} could not be listened on: ${kernel.named(told.errno)}`;
            }
            kernel.self.releaseAtExit({ listener: told.value });
            return told.value;
        },
        lock: async (name) => await locked(kernel, door, { folder: fd, name, state }),
        remove: async (name) => {
            await door.unlinkat(fd, name, 0);
        },
        socket: async (name) => {
            const told = await door.fstatat(fd, name, numbers.AT_SYMLINK_NOFOLLOW);
            return 'value' in told && told.value.kind === 'socket'
                ? identity(told.value)
                : undefined;
        },
    };
}
