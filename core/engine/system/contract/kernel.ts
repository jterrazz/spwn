import type { EnclaveDoor } from './enclave.ts';
import type { FieldDoor } from './field.ts';

// value: what a verb of the kernel answers: its value, or the system's number for why not.
export type Refused = { readonly errno: number };
export type Answered<Value> = { readonly value: Value };
export type Answer<Value> = Answered<Value> | Refused;

// value: every number the system names a flag, a kind of file or a refusal by, as the system the kernel runs numbers
// it.
export type Numbers = {
    readonly AT_REMOVEDIR: number;
    readonly AT_SYMLINK_NOFOLLOW: number;
    readonly EACCES: number;
    readonly EBADF: number;
    readonly EEXIST: number;
    readonly EILSEQ: number;
    readonly EINVAL: number;
    readonly EIO: number;
    readonly EISDIR: number;
    readonly ELOOP: number;
    readonly EMLINK: number;
    readonly ENAMETOOLONG: number;
    readonly ENOENT: number;
    readonly ENOTCONN: number;
    readonly ENOTDIR: number;
    readonly ENOTEMPTY: number;
    readonly ENOTSOCK: number;
    readonly EOPNOTSUPP: number;
    readonly EPERM: number;
    readonly ESRCH: number;
    readonly EWOULDBLOCK: number;
    readonly EXDEV: number;
    readonly LOCK_EX: number;
    readonly LOCK_NB: number;
    readonly LOCK_SH: number;
    readonly LOCK_UN: number;
    readonly O_APPEND: number;
    readonly O_CREAT: number;
    readonly O_DIRECTORY: number;
    readonly O_EXCL: number;
    readonly O_NOFOLLOW: number;
    readonly O_NONBLOCK: number;
    readonly O_RDONLY: number;
    readonly O_RDWR: number;
    readonly O_WRONLY: number;
    readonly RENAME_EXCLUSIVE: number;
    readonly RENAME_SWAP: number;
    readonly S_IFDIR: number;
    readonly S_IFLNK: number;
    readonly S_IFMT: number;
    readonly S_IFREG: number;
    readonly S_IFSOCK: number;
};

// value: the kind of a file, as its mode says it.
export type Kind = 'file' | 'folder' | 'link' | 'other' | 'socket';

// value: what the system says of a file: where it is, its kind, its mode, how many names it has, how long it is and
// whose.
export type Stat = {
    readonly dev: bigint;
    readonly ino: bigint;
    readonly kind: Kind;
    readonly mode: number;
    readonly nlink: number;
    readonly size: number;
    readonly uid: number;
};

// value: a file described with no door: what a stat says, when its bytes last changed, in milliseconds since the epoch,
// and the device it stands for, when it is one (a terminal's, which a session is known by).
export type Described = Stat & { readonly mtime: number; readonly rdev: bigint };

// value: the account this process runs as, as the system's list of users holds it for its real user, the one
// `KernelSelf.uid` names and the Go's `user.Current` reads: its name and its home. No variable of the environment is
// read: HOME, USER and LOGNAME may name anything.
export type Account = { readonly home: string; readonly name: string };

// value: what an act of the keychain answers: its value, or the status of the Security framework for why not, a
// number below zero (errSecItemNotFound -25300, errSecAuthFailed -25293 of a keychain locked, errSecUnimplemented -4
// where no keychain is).
export type Kept<Value> = { readonly status: number } | { readonly value: Value };

// value: the keychain's acts of the door, each on the keychain file at a whole path, each item a generic password of
// spwn's service named by its account, none drawing a prompt: one read, one said there by a status and no value, one
// kept (changed or added), one added (never changed: -25299 where one is there; then read back by the door itself:
// -25316 where it could not be, -26275 where it differs), one deleted, and every one deleted, counted.
export type KeychainDoor = {
    readonly add: (path: string, item: string, value: Uint8Array) => Promise<Kept<undefined>>;
    readonly delete: (path: string, item: string) => Promise<Kept<undefined>>;
    readonly forget: (path: string) => Promise<Kept<number>>;
    readonly holds: (path: string, item: string) => Promise<Kept<undefined>>;
    readonly keep: (path: string, item: string, value: Uint8Array) => Promise<Kept<undefined>>;
    readonly read: (path: string, item: string) => Promise<Kept<Uint8Array>>;
};

// value: the verbs of the door once it is loaded, each relative to a folder held by its descriptor, none following a
// link it is not asked to, and the numbers of the system they speak in. A copy of a descriptor shares its place in
// the file and is closed to a program started; a link made names the text it is given; a second name is given to a
// link itself, never to what it points to; the account is read from the system's list of users; the keychain's acts
// reach spwn's own items alone.
export type Door = {
    readonly close: (fd: number) => Promise<Answer<undefined>>;
    readonly constants: Numbers;
    readonly dup: (fd: number) => Promise<Answer<number>>;
    readonly enclave: EnclaveDoor;
    readonly fchmodat: (dir: number, name: string, mode: number) => Promise<Answer<undefined>>;
    readonly writer?: (fd: number) => Promise<Answer<number>>;
    readonly field: FieldDoor;
    readonly flock: (fd: number, operation: number) => Promise<Answer<undefined>>;
    readonly fstatat: (dir: number, path: string, flags: number) => Promise<Answer<Stat>>;
    readonly getpgid: (pid: number) => Promise<Answer<number>>;
    readonly getpwuid: () => Promise<Answer<Account>>;
    readonly getsid: (pid: number) => Promise<Answer<number>>;
    readonly keychain: KeychainDoor;
    readonly linkat: (dir: number, from: string, to: string) => Promise<Answer<undefined>>;
    readonly mkdirat: (dir: number, name: string, mode: number) => Promise<Answer<undefined>>;
    readonly openat: (
        dir: number,
        name: string,
        flags: number,
        mode: number,
    ) => Promise<Answer<number>>;
    readonly peercred: (connection: object) => Promise<Answer<number>>;
    readonly peerpid: (connection: object) => Promise<Answer<number>>;
    readonly readdir: (fd: number) => Promise<Answer<readonly string[]>>;
    readonly readlinkat: (dir: number, name: string) => Promise<Answer<string>>;
    readonly renameat: (
        dir: number,
        from: string,
        to: string,
        flags: number,
    ) => Promise<Answer<undefined>>;
    readonly symlinkat: (dir: number, name: string, target: string) => Promise<Answer<undefined>>;
    readonly unlinkat: (dir: number, name: string, flags: number) => Promise<Answer<undefined>>;
};

// value: what loading the door answers: the door, or why not: the name read or the file it holds failed, the file at
// the name is no longer the one written, the system refused to load it, or it loaded without every verb and number.
export type Load =
    | { readonly door: Door }
    | { readonly errno: number }
    | { readonly moved: true }
    | { readonly partial: true }
    | { readonly unloaded: true };

// value: the door this program carries, its bytes and the digest its build fixed.
export type Carried = { readonly bytes: Uint8Array; readonly digest: string };

// value: the verbs a program has with no door, before it is loaded and after, each on a path or a descriptor it was
// answered: a descriptor of the door's is read, written, flushed, changed and closed through them as well. A read
// answers what follows the place the last one left, nothing at the end; a write puts its bytes at the place it is
// given, so a descriptor opened to append, or a copy of one, is never written: EINVAL, on both systems, where Linux
// would append and macOS write at the place; `stat` and `realpath` follow every link, `lstat` and `openFile` none at
// the end of the path, and `openFile`, `stat` and `realpath` take a path from the root alone, EINVAL otherwise.
export type Boot = {
    readonly carried: () => Promise<Answer<Carried>>;
    readonly chmod: (path: string, mode: number) => Promise<Answer<undefined>>;
    readonly close: (fd: number) => Promise<Answer<undefined>>;
    readonly fchmod: (fd: number, mode: number) => Promise<Answer<undefined>>;
    readonly fstat: (fd: number) => Promise<Answer<Described>>;
    readonly fsync: (fd: number) => Promise<Answer<undefined>>;
    readonly load: (fd: number, path: string) => Promise<Load>;
    readonly lstat: (path: string) => Promise<Answer<Described>>;
    readonly mkdir: (path: string, mode: number) => Promise<Answer<undefined>>;
    readonly openExclusive: (path: string, mode: number) => Promise<Answer<number>>;
    readonly openFile: (path: string) => Promise<Answer<number>>;
    readonly openFolder: (path: string) => Promise<Answer<number>>;
    readonly read: (fd: number, count: number) => Promise<Answer<Uint8Array>>;
    readonly readdir: (path: string) => Promise<Answer<readonly string[]>>;
    readonly realpath: (path: string) => Promise<Answer<string>>;
    readonly rm: (path: string) => Promise<Answer<undefined>>;
    readonly stat: (path: string) => Promise<Answer<Described>>;
    readonly write: (fd: number, bytes: Uint8Array, at: number) => Promise<Answer<number>>;
};

// value: a program to start: named from the root, its arguments, its environment whole (no name empty or holding
// `=`, EINVAL otherwise), the folder it runs in, whether it leads a session of its own (so a group, and no terminal to
// ask through), and whether it is handed pipes or the three streams of this process, its terminal.
export type Spawn = {
    readonly args: readonly string[];
    readonly environment: Readonly<Record<string, string>>;
    readonly folder?: string;
    readonly program: string;
    readonly session: boolean;
    readonly streams: 'attended' | 'piped';
};

// value: how a program ended: its exit code, or the signal that ended it.
export type Exit = { readonly code: number } | { readonly signal: string };

// value: a program started: its process, its input written and ended, the next bytes of each of its two streams,
// nothing once one ended or when it was handed this process's own, the letting go of this process's ends of those two
// streams, a read waiting on one then answering nothing, and its end.
export type Child = {
    readonly close: () => Promise<void>;
    readonly end: () => Promise<void>;
    readonly errors: () => Promise<Uint8Array | undefined>;
    readonly exited: Promise<Exit>;
    readonly output: () => Promise<Uint8Array | undefined>;
    readonly pid: number;
    readonly write: (bytes: Uint8Array) => Promise<Answer<number>>;
};

// value: the signal a process or a group is sent; none asks whether it is there. The process is named by a whole number
// above 0, the group by one below -1; 0, -1, what is no whole number, and a signal to 1 are refused with EINVAL: the
// first process of the system is only asked whether it is there.
export type Sent = 0 | 'SIGINT' | 'SIGKILL' | 'SIGTERM';

// value: one connection accepted on a socket: its bytes read, nothing once it ended; bytes written in order; its
// closing once what waits is written; its cutting, which drops what waits; how many bytes wait for its reader; and the
// runtime's own socket, whose peer the door is asked.
export type Connection = {
    readonly close: () => void;
    readonly cut: () => void;
    readonly raw: object;
    readonly read: () => Promise<Uint8Array | undefined>;
    readonly waiting: () => number;
    readonly write: (bytes: Uint8Array) => void;
};

// value: a local socket listened on: the next connection it accepted, nothing once it is let go, its letting go,
// which takes away its name in the folder it was bound in, and its draining, which answers once every connection
// closed with bytes waiting has handed them to the system, or was cut once its linger passed.
export type Listener = {
    readonly accept: () => Promise<Connection | undefined>;
    readonly drained: () => Promise<void>;
    readonly stop: () => void;
};

// value: what a dial answers: a connection, which the dialler ends, or the system's number for why not.
export type Dialled = { readonly end: () => void };

// value: the clock of the system: the time of the wall and the time since an arbitrary start, both in milliseconds,
// and a timer that resolves once a time of the wall is reached, or at once when the signal it is handed is aborted.
export type KernelClock = {
    readonly monotonic: () => number;
    readonly now: () => number;
    readonly timer: (at: number, cancelled?: AbortSignal) => Promise<void>;
};

// value: the stream the process is held by, its stdin: its end, read to it, and the letting go of that read, which
// ends it.
export type Hold = { readonly ended: Promise<void>; readonly release: () => Promise<void> };

// value: a signal that ends the process, as its consumer is told it: an interrupt, a termination, and the hang-up of
// the terminal or the parent it was started from.
export type Signal = 'SIGHUP' | 'SIGINT' | 'SIGTERM';

// value: this process's own two standard streams, as a program another started reads and answers them: the next bytes
// of its input, nothing once it ended, and bytes written whole to its output, or the system's number for why not. A
// process takes them once.
export type Standard = {
    readonly read: () => Promise<Uint8Array | undefined>;
    readonly write: (bytes: Uint8Array) => Promise<Answer<undefined>>;
};

// value: what is let go when the process ends: the descriptor of a lock, or a listener.
export type Releasable = { readonly fd: number } | { readonly listener: Listener };

// value: the process the kernel runs as: its numbers, the program it runs from, the stream it is held by, the signals it is sent, and its end.
// What is handed to `releaseAtExit` is let go synchronously by `exit`, in reverse order of handing, then the process
// ends; a descriptor its owner closes through the kernel, or a listener the kernel answered that its owner lets go,
// leaves the list at that moment, so the number, given to another file, is never closed again, and no listener is let
// go twice. A signal is told to a handler that returns nothing, so it can await nothing before it ends the process;
// `signalled` is handed the signals its handler is told, every other left to the system's own way, and answers the
// handler's removal. `shown` writes to the terminal the process runs in, wherever its streams go: ENXIO in none.
export type KernelSelf = {
    readonly executable: string;
    readonly exit: (code: number) => never;
    readonly gid: number;
    readonly held: () => Hold;
    readonly pid: number;
    readonly releaseAtExit: (handle: Releasable) => void;
    readonly shown: (bytes: Uint8Array) => Answer<undefined>;
    readonly signalled: <Told extends Signal>(
        among: readonly Told[],
        handler: (signal: Told) => void,
    ) => () => void;
    readonly standard: () => Standard;
    readonly uid: number;
};

// value: the port the system brick's adapters stand on: the verbs before the door, the door loaded by them, the
// sockets, the clock, randomness, the system's word for a refusal's number, and the process. Every verb answers a
// promise. A change of the process's mask or folder exists only inside a compound verb, which sets it, does its one
// act and sets it back with nothing between: `listen`, which binds a bare name in the held folder under the socket's
// mask, and the letting go of a listener it answered, which takes that name away from inside the held folder. A
// folder the process stood in that it cannot open (one it may enter but not list) is not set back: the process is set
// at `/` instead. Every other verb is one call of the system, made whole before its promise settles, so verbs that
// interleave interleave whole calls: a program is started in its own folder and environment, never the process's.
export type Kernel = {
    readonly boot: Boot;
    readonly clock: KernelClock;
    readonly dial: (path: string) => Promise<Answer<Dialled>>;
    readonly isatty: (fd: number) => Promise<Answer<boolean>>;
    readonly kill: (pid: number, signal: Sent) => Promise<Answer<undefined>>;
    readonly listen: (dir: number, name: string, mode: number) => Promise<Answer<Listener>>;
    readonly named: (errno: number) => string;
    readonly random: (count: number) => Uint8Array;
    readonly self: KernelSelf;
    readonly spawn: (spawn: Spawn) => Promise<Answer<Child>>;
};
