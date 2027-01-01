import { fstatSync, lstatSync, readFileSync } from 'node:fs';

import type { FieldDoor } from '../../../contract/field.ts';
import type { Account, Answer, Numbers, Refused } from '../../../contract/kernel.ts';
import { enclaveOf } from './enclave.ts';
import type { EnclaveActs } from './enclave.ts';
import { fieldOf } from './field.ts';
import { keychainOf } from './keychain.ts';
import type { KeychainActs } from './keychain.ts';
import { doorDigest } from './sums.ts';

export type { Answer };

// invariant: this file is the one place of the program that loads `packages/native/door`, the addon that makes the calls of
// the system Bun has no stable way to make. Every verb answers a value or the system's own number for why not, and
// decides nothing: what a held folder is, and what is refused in it, is this brick's to say, above the kernel. A path
// is opened and a descriptor described by `node:fs`, which does on both systems what the door would: the flags as
// they are numbered here, the descriptor closed to a program started, the device and the number of a file whole.

const verbs = [
    'peercred',
    'peerpid',
    'openat',
    'fstatat',
    'mkdirat',
    'unlinkat',
    'renameat',
    'fchmodat',
    'readlinkat',
    'readdir',
    'flock',
    'writer',
    'marks',
    'carry',
    'fchdir',
    'getsid',
    'ahead',
    'getpgid',
    'dup',
    'symlinkat',
    'linkat',
    'getpwuid',
    'keychainFind',
    'keychainHolds',
    'keychainAdd',
    'keychainKeep',
    'keychainDelete',
    'keychainForget',
    'enclaveCreate',
    'enclavePublic',
    'enclaveSign',
    'presenceAsk',
    'vaultField',
    'vaultFieldAvailable',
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
    Record<(typeof verbs)[number], (...given: readonly (number | string | Uint8Array)[]) => unknown>
>;

// value: what the door says of a file: where it is, what it is, how many names it has, how long it is and whose.
export type Stat = {
    readonly dev: bigint;
    readonly ino: bigint;
    readonly mode: number;
    readonly nlink: number;
    readonly size: number;
    readonly uid: number;
};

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

function isAccount(told: unknown): told is Account {
    return (
        typeof told === 'object' &&
        told !== null &&
        typeof Reflect.get(told, 'home') === 'string' &&
        typeof Reflect.get(told, 'name') === 'string'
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

// value: the door loaded, as the addon answers it: the numbers of the system, and each verb, answering at once a value
// or the system's refusal. The kernel hands it to the brick as promises.
export type Door = {
    readonly constants: Numbers;
    readonly dup: (fd: number) => Answer<number>;
    readonly enclave: EnclaveActs;
    readonly fchdir: (fd: number) => Answer<undefined>;
    readonly fchmodat: (dir: number, name: string, mode: number) => Answer<undefined>;
    readonly carry: (from: number, to: number) => Answer<undefined>;
    readonly marks: (fd: number) => Answer<readonly string[]>;
    readonly writer: (fd: number) => Answer<number>;
    readonly field: FieldDoor;
    readonly flock: (fd: number, operation: number) => Answer<undefined>;
    readonly fstatat: (dir: number, path: string, flags: number) => Answer<Stat>;
    readonly getpgid: (pid: number) => Answer<number>;
    readonly getpwuid: () => Answer<Account>;
    readonly getsid: (pid: number) => Answer<number>;
    readonly keychain: KeychainActs;
    readonly linkat: (dir: number, from: string, to: string) => Answer<undefined>;
    readonly mkdirat: (dir: number, name: string, mode: number) => Answer<undefined>;
    readonly openat: (dir: number, name: string, flags: number, mode: number) => Answer<number>;
    readonly peercred: (socket: number) => Answer<number>;
    readonly peerpid: (socket: number) => Answer<number>;
    readonly readdir: (fd: number) => Answer<readonly string[]>;
    readonly readlinkat: (dir: number, name: string) => Answer<string>;
    readonly renameat: (dir: number, from: string, to: string, flags: number) => Answer<undefined>;
    readonly symlinkat: (dir: number, name: string, target: string) => Answer<undefined>;
    readonly ahead: (fd: number) => Answer<number>;
    readonly unlinkat: (dir: number, name: string, flags: number) => Answer<undefined>;
};

// value: what loading the door answers at once: the door, or why not: the file at the name is no longer the one
// written, it could not be read, the system refused to load it, or it loaded without every verb and number.
export type NativeLoad =
    | { readonly door: Door }
    | { readonly moved: true }
    | { readonly partial: true }
    | { readonly thrown: unknown }
    | { readonly unloaded: true };

// invariant: the program carries the door of the system it was built for and no other, with the digest its build
// fixed (`sums.ts`): the bundler takes the branch of its target alone. The bytes are read from where the program
// holds them and never handed to Bun to load, which would write them into the system's temporary folder and load what
// it finds there (`placed.ts`).
const embedded: unknown =
    process.platform === 'darwin'
        ? await import('../../../../../../../.artifacts/door/darwin-arm64.door', {
              with: { type: 'file' },
          })
        : await import('../../../../../../../.artifacts/door/linux-arm64.door', {
              with: { type: 'file' },
          });

function named(imported: unknown): string {
    const told: unknown =
        typeof imported === 'object' && imported !== null
            ? Reflect.get(imported, 'default')
            : undefined;
    return typeof told === 'string' ? told : '';
}

// value: the bytes of the door this program carries, and the digest its build fixed.
export function carried(): { readonly bytes: Uint8Array; readonly digest: string } {
    return { bytes: readFileSync(named(embedded)), digest: doorDigest() };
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
    const texts = (told: unknown): Answer<readonly string[]> =>
        Array.isArray(told) && told.every((one) => typeof one === 'string')
            ? { value: told }
            : failed(told);
    return {
        constants,
        dup: (fd) => counted(native.dup(fd)),
        enclave: enclaveOf(native),
        fchdir: (fd) => done(native.fchdir(fd)),
        fchmodat: (dir, name, mode) => done(native.fchmodat(dir, name, mode)),
        carry: (from, to) => done(native.carry(from, to)),
        marks: (fd) => texts(native.marks(fd)),
        writer: (fd) => counted(native.writer(fd)),
        field: fieldOf(native),
        flock: (fd, operation) => done(native.flock(fd, operation)),
        fstatat: (dir, path, flags) => {
            const told = native.fstatat(dir, path, flags);
            return isStat(told) ? { value: told } : failed(told);
        },
        getpgid: (pid) => counted(native.getpgid(pid)),
        getpwuid: () => {
            const told = native.getpwuid();
            return isAccount(told) ? { value: { home: told.home, name: told.name } } : failed(told);
        },
        getsid: (pid) => counted(native.getsid(pid)),
        keychain: keychainOf(native),
        linkat: (dir, from, to) => done(native.linkat(dir, from, to)),
        mkdirat: (dir, name, mode) => done(native.mkdirat(dir, name, mode)),
        openat: (dir, name, flags, mode) => counted(native.openat(dir, name, flags, mode)),
        peercred: (socket) => counted(native.peercred(socket)),
        peerpid: (socket) => counted(native.peerpid(socket)),
        readdir: (fd) => texts(native.readdir(fd)),
        readlinkat: (dir, name) => {
            const told = native.readlinkat(dir, name);
            return typeof told === 'string' ? { value: told } : failed(told);
        },
        renameat: (dir, from, to, flags) => done(native.renameat(dir, from, to, flags)),
        symlinkat: (dir, name, target) => done(native.symlinkat(dir, name, target)),
        ahead: (fd) => counted(native.ahead(fd)),
        unlinkat: (dir, name, flags) => done(native.unlinkat(dir, name, flags)),
    };
}

// invariant: what is at the door's name when it is loaded is the file this program wrote, by its device and its
// number, compared right before the system loads it by that name, with nothing between the two; a door that is not
// whole, a verb or a number missing, is refused.
export function loaded(fd: number, path: string): NativeLoad {
    try {
        const kept = fstatSync(fd, { bigint: true });
        const found = lstatSync(path, { bigint: true });
        if (kept.dev !== found.dev || kept.ino !== found.ino) {
            return { moved: true };
        }
    } catch (error) {
        return { thrown: error };
    }
    const addon: { exports: unknown } = { exports: {} };
    try {
        process.dlopen(addon, path);
    } catch {
        return { unloaded: true };
    }
    const exported = addon.exports;
    const held: unknown =
        typeof exported === 'object' && exported !== null
            ? Reflect.get(exported, 'constants')
            : undefined;
    return isNative(exported) && isNumbers(held)
        ? { door: faced(exported, held) }
        : { partial: true };
}
