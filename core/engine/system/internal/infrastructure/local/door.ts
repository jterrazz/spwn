import { closeSync, fstatSync, lstatSync, readFileSync } from 'node:fs';

import { code, placed, stayed } from './placed.ts';

// invariant: this file is the one place of the program that loads `native/door`, the addon that makes the calls of
// the system Bun has no stable way to make. Every verb answers a value or the system's own number for why not, and
// decides nothing: what a held folder is, and what is refused in it, is this brick's to say, above this file. A path
// is opened and a descriptor described by `node:fs`, which does on both systems what the door would: the flags as
// they are numbered here, the descriptor closed to a program started, the device and the number of a file whole.

const verbs = [
    'peercred',
    'openat',
    'fstatat',
    'mkdirat',
    'unlinkat',
    'renameat',
    'fchmodat',
    'readlinkat',
    'readdir',
    'flock',
    'fchdir',
    'getsid',
] as const;

const numbers = [
    'O_RDONLY',
    'O_WRONLY',
    'O_RDWR',
    'O_APPEND',
    'O_CREAT',
    'O_EXCL',
    'O_NOFOLLOW',
    'O_DIRECTORY',
    'O_NONBLOCK',
    'AT_SYMLINK_NOFOLLOW',
    'AT_REMOVEDIR',
    'LOCK_SH',
    'LOCK_EX',
    'LOCK_NB',
    'LOCK_UN',
    'RENAME_EXCLUSIVE',
    'RENAME_SWAP',
    'S_IFMT',
    'S_IFREG',
    'S_IFDIR',
    'S_IFLNK',
    'S_IFSOCK',
    'EACCES',
    'EBADF',
    'EEXIST',
    'EILSEQ',
    'EINVAL',
    'EIO',
    'EISDIR',
    'ELOOP',
    'EMLINK',
    'ENAMETOOLONG',
    'ENOENT',
    'ENOTCONN',
    'ENOTDIR',
    'ENOTEMPTY',
    'ENOTSOCK',
    'EOPNOTSUPP',
    'EPERM',
    'ESRCH',
    'EWOULDBLOCK',
    'EXDEV',
] as const;

type Native = Readonly<
    Record<(typeof verbs)[number], (...given: readonly (number | string)[]) => unknown>
>;

// value: every number the system names a flag, a kind of file or a refusal by, as the system this program runs on
// numbers it.
export type Numbers = Readonly<Record<(typeof numbers)[number], number>>;

// value: what the system says of a file: where it is, what it is, how many names it has, how long it is and whose.
export type Stat = {
    readonly dev: bigint;
    readonly ino: bigint;
    readonly mode: number;
    readonly nlink: number;
    readonly size: number;
    readonly uid: number;
};

// value: what a verb answers: its value, or the system's number for why not, one of `constants`.
export type Refused = { readonly errno: number };
export type Answered<Value> = { readonly value: Value };
export type Answer<Value> = Answered<Value> | Refused;

function isNative(addon: unknown): addon is Native {
    return (
        typeof addon === 'object' &&
        addon !== null &&
        verbs.every((verb) => typeof Reflect.get(addon, verb) === 'function')
    );
}

function isNumbers(held: unknown): held is Numbers {
    return (
        typeof held === 'object' &&
        held !== null &&
        numbers.every((name) => Number.isInteger(Reflect.get(held, name)))
    );
}

function isStat(told: unknown): told is Stat {
    return (
        typeof told === 'object' &&
        told !== null &&
        typeof Reflect.get(told, 'dev') === 'bigint' &&
        typeof Reflect.get(told, 'ino') === 'bigint' &&
        ['mode', 'nlink', 'size', 'uid'].every((field) =>
            Number.isInteger(Reflect.get(told, field)),
        )
    );
}

// value: the door loaded: the numbers of the system, and each verb, answering a value or the system's refusal.
export type Door = {
    readonly constants: Numbers;
    readonly fchdir: (fd: number) => Answer<undefined>;
    readonly fchmodat: (dir: number, name: string, mode: number) => Answer<undefined>;
    readonly flock: (fd: number, operation: number) => Answer<undefined>;
    readonly fstatat: (dir: number, path: string, flags: number) => Answer<Stat>;
    readonly getsid: (pid: number) => Answer<number>;
    readonly mkdirat: (dir: number, name: string, mode: number) => Answer<undefined>;
    readonly openat: (dir: number, name: string, flags: number, mode: number) => Answer<number>;
    readonly peercred: (socket: number) => Answer<number>;
    readonly readdir: (fd: number) => Answer<readonly string[]>;
    readonly readlinkat: (dir: number, name: string) => Answer<string>;
    readonly renameat: (dir: number, from: string, to: string, flags: number) => Answer<undefined>;
    readonly unlinkat: (dir: number, name: string, flags: number) => Answer<undefined>;
};

// value: the door, or the sentence that says why this program may not load it.
export type Opened = { readonly door: Door } | { readonly refused: string };

// invariant: the program carries the door of the system it was built for and no other, with the digest its build
// fixed: each is named as a file to embed, and the bundler takes the branch of its target alone. The door's bytes are
// read from where the program holds them, and never handed to Bun to load: Bun would write them into the system's
// temporary folder and load what it finds there (`placed.ts`).
const embedded: unknown =
    process.platform === 'darwin'
        ? await import('../../../../../../.artifacts/door/darwin-arm64.door', {
              with: { type: 'file' },
          })
        : await import('../../../../../../.artifacts/door/linux-arm64.door', {
              with: { type: 'file' },
          });
const fixed: unknown =
    process.platform === 'darwin'
        ? await import('../../../../../../.artifacts/door/darwin-arm64.door.sha256', {
              with: { type: 'text' },
          })
        : await import('../../../../../../.artifacts/door/linux-arm64.door.sha256', {
              with: { type: 'text' },
          });

function named(module: unknown): string {
    const told: unknown =
        typeof module === 'object' && module !== null ? Reflect.get(module, 'default') : undefined;
    return typeof told === 'string' ? told : '';
}

// invariant: a number below zero is the system's refusal, and what no verb is known to answer is a failure too.
function faced(native: Native, constants: Numbers): Door {
    const failed = (told: unknown): Refused => ({
        errno: typeof told === 'number' && told < 0 ? -told : constants.EIO,
    });
    const counted = (told: unknown): Answer<number> =>
        typeof told === 'number' && Number.isInteger(told) && told >= 0
            ? { value: told }
            : failed(told);
    const done = (told: unknown): Answer<undefined> =>
        told === 0 ? { value: undefined } : failed(told);
    return {
        constants,
        fchdir: (fd) => done(native.fchdir(fd)),
        fchmodat: (dir, name, mode) => done(native.fchmodat(dir, name, mode)),
        flock: (fd, operation) => done(native.flock(fd, operation)),
        fstatat: (dir, path, flags) => {
            const told = native.fstatat(dir, path, flags);
            return isStat(told) ? { value: told } : failed(told);
        },
        getsid: (pid) => counted(native.getsid(pid)),
        mkdirat: (dir, name, mode) => done(native.mkdirat(dir, name, mode)),
        openat: (dir, name, flags, mode) => counted(native.openat(dir, name, flags, mode)),
        peercred: (socket) => counted(native.peercred(socket)),
        readdir: (fd) => {
            const told = native.readdir(fd);
            return Array.isArray(told) && told.every((name) => typeof name === 'string')
                ? { value: told }
                : failed(told);
        },
        readlinkat: (dir, name) => {
            const told = native.readlinkat(dir, name);
            return typeof told === 'string' ? { value: told } : failed(told);
        },
        renameat: (dir, from, to, flags) => done(native.renameat(dir, from, to, flags)),
        unlinkat: (dir, name, flags) => done(native.unlinkat(dir, name, flags)),
    };
}

// invariant: the file the door is loaded from is gone once the system has loaded it, whether it loaded or not, and a
// door that is not whole, a verb or a number missing, is refused.
function moved(fd: number, path: string): string | undefined {
    try {
        const kept = fstatSync(fd, { bigint: true });
        const found = lstatSync(path, { bigint: true });
        return kept.dev === found.dev && kept.ino === found.ino
            ? undefined
            : `refused: ${path} is no longer the door this program wrote`;
    } catch (error) {
        return `refused: ${path} cannot be read: ${code(error)}`;
    }
}

// invariant: what is at the door's name when it is loaded is the file this program wrote, by its device and its
// number, compared right before the system loads it by that name.
export function loaded(where: { readonly fd: number; readonly path: string }): Opened {
    const { fd, path } = where;
    const addon: { exports: unknown } = { exports: {} };
    let refused = moved(fd, path);
    if (refused === undefined) {
        try {
            process.dlopen(addon, path);
        } catch {
            refused = 'refused: the door of the system did not load';
        }
    }
    closeSync(fd);
    const why = stayed(path);
    if (refused !== undefined || why !== undefined) {
        return {
            refused:
                refused ??
                `refused: the door was loaded, and ${path} could not be taken away: ${why ?? ''}`,
        };
    }
    const exported = addon.exports;
    const held: unknown =
        typeof exported === 'object' && exported !== null
            ? Reflect.get(exported, 'constants')
            : undefined;
    return isNative(exported) && isNumbers(held)
        ? { door: faced(exported, held) }
        : { refused: 'refused: the door of the system did not load whole' };
}

// value: the door this program carries, loaded from the folder `door` of the state folder it is given.
export function opened(state: string): Opened {
    let bytes: Uint8Array;
    try {
        bytes = readFileSync(named(embedded));
    } catch (error) {
        return { refused: `refused: the door this program carries cannot be read: ${code(error)}` };
    }
    const where = placed(state, bytes, named(fixed));
    return 'path' in where ? loaded(where) : where;
}
