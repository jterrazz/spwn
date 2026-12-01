// invariant: this file is the one place of the program that loads `native/door`, the addon that makes the calls of
// the system Bun has no stable way to make. Every verb answers a value or the system's own number for why not, and
// decides nothing: what a held folder is, and what is refused in it, is this brick's to say, above this file.

const verbs = [
    'peercred',
    'open',
    'openat',
    'fstat',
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

// invariant: the program carries the door of the system it was built for and no other: each door is named as a file
// to embed, and the bundler takes the branch of its target alone.
const embedded: unknown =
    process.platform === 'darwin'
        ? await import('../../../../../../.artifacts/door/darwin-arm64.door', {
              with: { type: 'file' },
          })
        : await import('../../../../../../.artifacts/door/linux-arm64.door', {
              with: { type: 'file' },
          });

// invariant: a door that is not whole, its file, a verb or a number missing, ends the program as it starts.
function load(file: unknown): { readonly constants: Numbers; readonly native: Native } {
    const path: unknown =
        typeof file === 'object' && file !== null ? Reflect.get(file, 'default') : undefined;
    const addon: { exports: unknown } = { exports: {} };
    if (typeof path === 'string') {
        process.dlopen(addon, path);
    }
    const loaded = addon.exports;
    const held: unknown =
        typeof loaded === 'object' && loaded !== null
            ? Reflect.get(loaded, 'constants')
            : undefined;
    if (!isNative(loaded) || !isNumbers(held)) {
        throw new Error('the door of the system did not load whole');
    }
    return { constants: held, native: loaded };
}

const { constants, native } = load(embedded);

export { constants };

// invariant: a number below zero is the system's refusal, and what no verb is known to answer is a failure too.
function failed(told: unknown): Refused {
    return { errno: typeof told === 'number' && told < 0 ? -told : constants.EIO };
}

function counted(told: unknown): Answer<number> {
    return typeof told === 'number' && Number.isInteger(told) && told >= 0
        ? { value: told }
        : failed(told);
}

function done(told: unknown): Answer<undefined> {
    return told === 0 ? { value: undefined } : failed(told);
}

function stated(told: unknown): Answer<Stat> {
    return isStat(told) ? { value: told } : failed(told);
}

export function peercred(socket: number): Answer<number> {
    return counted(native.peercred(socket));
}

export function open(path: string, flags: number, mode: number): Answer<number> {
    return counted(native.open(path, flags, mode));
}

export function openat(dir: number, name: string, flags: number, mode: number): Answer<number> {
    return counted(native.openat(dir, name, flags, mode));
}

export function fstat(fd: number): Answer<Stat> {
    return stated(native.fstat(fd));
}

export function fstatat(dir: number, path: string, flags: number): Answer<Stat> {
    return stated(native.fstatat(dir, path, flags));
}

export function mkdirat(dir: number, name: string, mode: number): Answer<undefined> {
    return done(native.mkdirat(dir, name, mode));
}

export function unlinkat(dir: number, name: string, flags: number): Answer<undefined> {
    return done(native.unlinkat(dir, name, flags));
}

export function renameat(dir: number, from: string, to: string, flags: number): Answer<undefined> {
    return done(native.renameat(dir, from, to, flags));
}

export function fchmodat(dir: number, name: string, mode: number): Answer<undefined> {
    return done(native.fchmodat(dir, name, mode));
}

export function readlinkat(dir: number, name: string): Answer<string> {
    const told = native.readlinkat(dir, name);
    return typeof told === 'string' ? { value: told } : failed(told);
}

export function readdir(fd: number): Answer<readonly string[]> {
    const told = native.readdir(fd);
    return Array.isArray(told) && told.every((name) => typeof name === 'string')
        ? { value: told }
        : failed(told);
}

export function flock(fd: number, operation: number): Answer<undefined> {
    return done(native.flock(fd, operation));
}

export function fchdir(fd: number): Answer<undefined> {
    return done(native.fchdir(fd));
}

export function getsid(pid: number): Answer<number> {
    return counted(native.getsid(pid));
}
