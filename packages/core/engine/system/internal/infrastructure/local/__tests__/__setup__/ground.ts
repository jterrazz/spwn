import { utimesSync } from 'node:fs';

import type { Door, Kernel, Stat } from '../../../../../contract/kernel.ts';
import { opened } from '../../placed.ts';

// value: a file a test plants, and how many seconds before the instant the test asks about it was last written; a
// negative age is after that instant.
export type Aged = {
    readonly age: number;
    readonly bytes: string | Uint8Array;
    readonly path: string;
};

// value: what a test does to the files of the world its kernel runs in, and sees of them, by the verbs of that kernel
// alone: the same code makes and reads a folder on every kernel.
export type Ground = {
    readonly another: () => Kernel;
    readonly chmod: (path: string, mode: number) => Promise<void>;
    readonly door: Door;
    readonly folder: (prefix: string) => Promise<string>;
    readonly kernel: Kernel;
    readonly link: (from: string, to: string) => Promise<void>;
    readonly list: (path: string) => Promise<readonly string[]>;
    readonly loadDoor: (process: Kernel) => Promise<Door>;
    readonly mkdir: (path: string, mode: number) => Promise<void>;
    readonly mode: (path: string) => Promise<number | undefined>;
    readonly plant: (files: readonly Aged[]) => Promise<number>;
    readonly read: (path: string) => Promise<Uint8Array>;
    readonly remove: (path: string) => Promise<void>;
    readonly rename: (from: string, to: string) => Promise<void>;
    readonly stat: (path: string) => Promise<Stat | undefined>;
    readonly symlink: (target: string, path: string) => Promise<void>;
    readonly uid: (path: string) => Promise<number | undefined>;
    readonly user: number;
    readonly write: (path: string, bytes: string | Uint8Array, mode?: number) => Promise<void>;
};

type Said = { readonly errno: number } | { readonly value: unknown };

const chunk = 1_048_576;

function sure<Value>(
    told: { readonly errno: number } | { readonly value: Value },
    what: string,
): Value {
    if ('errno' in told) {
        throw new Error(`${what}: refused with ${String(told.errno)}`);
    }
    return told.value;
}

async function done(told: Promise<Said>, what: string): Promise<void> {
    sure(await told, what);
}

function parts(path: string): readonly [string, string] {
    const cut = path.lastIndexOf('/');
    return [cut === 0 ? '/' : path.slice(0, cut), path.slice(cut + 1)];
}

async function inside(
    kernel: Kernel,
    path: string,
    use: (dir: number, entry: string) => Promise<void>,
): Promise<void> {
    const [folder, entry] = parts(path);
    const dir = sure(await kernel.boot.openFolder(folder), `open ${folder}`);
    try {
        await use(dir, entry);
    } finally {
        await kernel.boot.close(dir);
    }
}

// value: the verbs that need no door: a file made, read, listed, described, changed and taken away.
function plain(
    kernel: Kernel,
): Pick<
    Ground,
    'chmod' | 'list' | 'mkdir' | 'mode' | 'read' | 'remove' | 'stat' | 'uid' | 'write'
> {
    const stat = async (path: string): Promise<Stat | undefined> => {
        const told = await kernel.boot.lstat(path);
        return 'errno' in told ? undefined : told.value;
    };
    return {
        chmod: async (path, mode) => {
            await done(kernel.boot.chmod(path, mode), `chmod ${path}`);
        },
        list: async (path) => sure(await kernel.boot.readdir(path), `readdir ${path}`).toSorted(),
        mkdir: async (path, mode) => {
            await done(kernel.boot.mkdir(path, mode), `mkdir ${path}`);
        },
        mode: async (path) => {
            const described = await stat(path);
            return described === undefined ? undefined : described.mode % 0o1000;
        },
        read: async (path) => {
            const fd = sure(await kernel.boot.openFile(path), `open ${path}`);
            const read: number[] = [];
            for (let next = chunk; next > 0;) {
                const bytes = sure(await kernel.boot.read(fd, chunk), `read ${path}`);
                for (const byte of bytes) {
                    read.push(byte);
                }
                next = bytes.length;
            }
            await kernel.boot.close(fd);
            return Uint8Array.from(read);
        },
        remove: async (path) => {
            await done(kernel.boot.rm(path), `rm ${path}`);
        },
        stat,
        uid: async (path) => {
            const described = await stat(path);
            return described?.uid;
        },
        write: async (path, bytes, mode = 0o600) => {
            await kernel.boot.rm(path);
            const fd = sure(await kernel.boot.openExclusive(path, mode), `create ${path}`);
            const given = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
            if (given.length > 0) {
                sure(await kernel.boot.write(fd, given, 0), `write ${path}`);
            }
            await kernel.boot.close(fd);
        },
    };
}

// value: the verbs that go through the door: a second name, a new name, a link.
function doored(kernel: Kernel, door: Door): Pick<Ground, 'link' | 'rename' | 'symlink'> {
    return {
        link: async (from, to) => {
            await inside(kernel, to, async (dir, entry) => {
                await done(door.linkat(dir, parts(from)[1], entry), `link ${to}`);
            });
        },
        rename: async (from, to) => {
            if (parts(from)[0] !== parts(to)[0]) {
                throw new Error('a test renames inside one folder');
            }
            await inside(kernel, from, async (dir, entry) => {
                await done(door.renameat(dir, entry, parts(to)[1], 0), `rename ${from}`);
            });
        },
        symlink: async (target, path) => {
            await inside(kernel, path, async (dir, entry) => {
                await done(door.symlinkat(dir, entry, target), `symlink ${path}`);
            });
        },
    };
}

// value: files written so that each was last written `age` seconds before the instant answered: set by the file's own
// times on the real kernel, and by the emulated clock moved forward between writes on an emulated one.
function planting(
    kernel: Kernel,
    real: boolean,
    write: Ground['write'],
): (files: readonly Aged[]) => Promise<number> {
    return async (files) => {
        if (real) {
            const instant = 1_764_633_600;
            for (const file of files) {
                await write(file.path, file.bytes);
                utimesSync(file.path, instant - file.age, instant - file.age);
            }
            return instant * 1000;
        }
        const now = kernel.clock.now() + Math.max(...files.map((file) => file.age)) * 1000 + 10;
        for (const file of files.toSorted((one, two) => two.age - one.age)) {
            await kernel.clock.timer(now - file.age * 1000);
            await write(file.path, file.bytes);
        }
        return now;
    };
}

// value: the ground of a kernel in a folder of its own: a door loaded from a state folder of this user's alone, and
// the folders a test makes under that folder, each its user's alone.
export async function ground(
    kernel: Kernel,
    base: string,
    real: boolean,
    another: () => Kernel,
): Promise<Ground> {
    let count = 0;
    const loadDoor = async (process: Kernel): Promise<Door> => {
        count += 1;
        const state = `${base}/door-state${String(count)}`;
        sure(await process.boot.mkdir(state, 0o700), 'mkdir door-state');
        const told = await opened(process, state);
        if ('refused' in told) {
            throw new Error(told.refused);
        }
        return told.door;
    };
    const door = await loadDoor(kernel);
    const files = plain(kernel);
    return {
        ...files,
        ...doored(kernel, door),
        another,
        door,
        folder: async (prefix) => {
            count += 1;
            const path = `${base}/${prefix}${String(count)}`;
            sure(await kernel.boot.mkdir(path, 0o700), `mkdir ${path}`);
            return sure(await kernel.boot.realpath(path), `realpath ${path}`);
        },
        kernel,
        loadDoor,
        plant: planting(kernel, real, files.write),
        user: kernel.self.uid,
    };
}
