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

// value: a file described before the door: what a stat says, and when its bytes last changed, in milliseconds since
// the epoch.
export type Described = Stat & { readonly mtime: number };

// value: the verbs of the door once it is loaded, each relative to a folder held by its descriptor, none following a
// link it is not asked to, and the numbers of the system they speak in.
export type Door = {
    readonly close: (fd: number) => Promise<Answer<undefined>>;
    readonly constants: Numbers;
    readonly fchmodat: (dir: number, name: string, mode: number) => Promise<Answer<undefined>>;
    readonly flock: (fd: number, operation: number) => Promise<Answer<undefined>>;
    readonly fstatat: (dir: number, path: string, flags: number) => Promise<Answer<Stat>>;
    readonly getsid: (pid: number) => Promise<Answer<number>>;
    readonly mkdirat: (dir: number, name: string, mode: number) => Promise<Answer<undefined>>;
    readonly openat: (
        dir: number,
        name: string,
        flags: number,
        mode: number,
    ) => Promise<Answer<number>>;
    readonly peercred: (connection: object) => Promise<Answer<number>>;
    readonly readdir: (fd: number) => Promise<Answer<readonly string[]>>;
    readonly readlinkat: (dir: number, name: string) => Promise<Answer<string>>;
    readonly renameat: (
        dir: number,
        from: string,
        to: string,
        flags: number,
    ) => Promise<Answer<undefined>>;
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

// value: the verbs a program has before its door is loaded, each on a path or a descriptor it was answered.
export type Boot = {
    readonly carried: () => Promise<Answer<Carried>>;
    readonly chmod: (path: string, mode: number) => Promise<Answer<undefined>>;
    readonly close: (fd: number) => Promise<Answer<undefined>>;
    readonly fstat: (fd: number) => Promise<Answer<Described>>;
    readonly load: (fd: number, path: string) => Promise<Load>;
    readonly lstat: (path: string) => Promise<Answer<Described>>;
    readonly mkdir: (path: string, mode: number) => Promise<Answer<undefined>>;
    readonly openExclusive: (path: string, mode: number) => Promise<Answer<number>>;
    readonly openFolder: (path: string) => Promise<Answer<number>>;
    readonly readdir: (path: string) => Promise<Answer<readonly string[]>>;
    readonly rm: (path: string) => Promise<Answer<undefined>>;
    readonly write: (fd: number, bytes: Uint8Array, at: number) => Promise<Answer<number>>;
};

// value: one connection accepted on a socket: its bytes read, nothing once it ended; bytes written in order; its
// closing once what waits is written; and the runtime's own socket, whose peer the door is asked.
export type Connection = {
    readonly close: () => void;
    readonly raw: object;
    readonly read: () => Promise<Uint8Array | undefined>;
    readonly write: (bytes: Uint8Array) => void;
};

// value: a local socket listened on: the next connection it accepted, nothing once it is let go, and its letting go,
// which takes away its name in the folder it was bound in.
export type Listener = {
    readonly accept: () => Promise<Connection | undefined>;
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

// value: a signal that ends the process, as its consumer is told it.
export type Signal = 'SIGINT' | 'SIGTERM';

// value: what is let go when the process ends: the descriptor of a lock, or a listener.
export type Releasable = { readonly fd: number } | { readonly listener: Listener };

// value: the process the kernel runs as: its numbers, the stream it is held by, the signals it is sent, and its end.
// What is handed to `releaseAtExit` is let go synchronously by `exit`, in reverse order of handing, then the process
// ends; a descriptor its owner closes through the kernel, or a listener the kernel answered that its owner lets go,
// leaves the list at that moment, so the number, given to another file, is never closed again, and no listener is let
// go twice. A signal is told to a handler that returns nothing, so it can await nothing before it ends the process;
// `signalled` answers the handler's removal.
export type KernelSelf = {
    readonly exit: (code: number) => never;
    readonly gid: number;
    readonly held: () => Hold;
    readonly pid: number;
    readonly releaseAtExit: (handle: Releasable) => void;
    readonly signalled: (handler: (signal: Signal) => void) => () => void;
    readonly uid: number;
};

// value: the port the system brick's adapters stand on: the verbs before the door, the door loaded by them, the
// sockets, the clock, randomness, the system's word for a refusal's number, and the process. Every verb answers a
// promise. A change of the process's mask or folder exists only inside a compound verb, which sets it, does its one
// act and sets it back with nothing between: `listen`, which binds a bare name in the held folder under the socket's
// mask, and the letting go of a listener it answered, which takes that name away from inside the held folder. A
// folder the process stood in that it cannot open (one it may enter but not list) is not set back: the process is set
// at `/` instead.
export type Kernel = {
    readonly boot: Boot;
    readonly clock: KernelClock;
    readonly dial: (path: string) => Promise<Answer<Dialled>>;
    readonly listen: (dir: number, name: string, mode: number) => Promise<Answer<Listener>>;
    readonly named: (errno: number) => string;
    readonly random: (count: number) => Uint8Array;
    readonly self: KernelSelf;
};
