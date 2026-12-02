// value: the system a kernel speaks for: Linux on arm64, as the benches run it, or Darwin, as a Mac runs it.
export type KernelName = 'darwin' | 'linux';

// value: the numbers of a system's errors, flags, kinds and locks, under the names the kernel's contract gives them.
export type Numbers = Readonly<Record<string, number>> & {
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
    readonly ENXIO: number;
    readonly EOPNOTSUPP: number;
    readonly EPERM: number;
    readonly ESPIPE: number;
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
    readonly S_IFIFO: number;
    readonly S_IFLNK: number;
    readonly S_IFMT: number;
    readonly S_IFREG: number;
    readonly S_IFSOCK: number;
};

const kinds = {
    S_IFDIR: 0o04_0000,
    S_IFIFO: 0o01_0000,
    S_IFLNK: 0o12_0000,
    S_IFMT: 0o17_0000,
    S_IFREG: 0o10_0000,
    S_IFSOCK: 0o14_0000,
};

const locks = { LOCK_EX: 2, LOCK_NB: 4, LOCK_SH: 1, LOCK_UN: 8 };

// value: Linux's numbers on arm64, whose O_DIRECTORY and O_NOFOLLOW are not x86's.
const linux: Numbers = {
    ...kinds,
    ...locks,
    AT_REMOVEDIR: 0x2_00,
    AT_SYMLINK_NOFOLLOW: 0x1_00,
    EACCES: 13,
    EADDRINUSE: 98,
    EAGAIN: 11,
    EBADF: 9,
    EEXIST: 17,
    EFAULT: 14,
    EILSEQ: 84,
    EINVAL: 22,
    EIO: 5,
    EISDIR: 21,
    ELOOP: 40,
    EMLINK: 31,
    ENAMETOOLONG: 36,
    ENOENT: 2,
    ENOSPC: 28,
    ENOTCONN: 107,
    ENOTDIR: 20,
    ENOTEMPTY: 39,
    ENOTSOCK: 88,
    ENOTSUP: 95,
    ENXIO: 6,
    EOPNOTSUPP: 95,
    EPERM: 1,
    ESPIPE: 29,
    ESRCH: 3,
    EWOULDBLOCK: 11,
    EXDEV: 18,
    O_APPEND: 0o2000,
    O_CREAT: 0o100,
    O_DIRECTORY: 0o4_0000,
    O_EXCL: 0o200,
    O_NOFOLLOW: 0o10_0000,
    O_NONBLOCK: 0o4000,
    O_RDONLY: 0,
    O_RDWR: 2,
    O_WRONLY: 1,
    RENAME_EXCLUSIVE: 1,
    RENAME_SWAP: 2,
};

const darwin: Numbers = {
    ...kinds,
    ...locks,
    AT_REMOVEDIR: 0x80,
    AT_SYMLINK_NOFOLLOW: 0x20,
    EACCES: 13,
    EADDRINUSE: 48,
    EAGAIN: 35,
    EBADF: 9,
    EEXIST: 17,
    EFAULT: 14,
    EILSEQ: 92,
    EINVAL: 22,
    EIO: 5,
    EISDIR: 21,
    ELOOP: 62,
    EMLINK: 31,
    ENAMETOOLONG: 63,
    ENOENT: 2,
    ENOSPC: 28,
    ENOTCONN: 57,
    ENOTDIR: 20,
    ENOTEMPTY: 66,
    ENOTSOCK: 38,
    ENOTSUP: 45,
    ENXIO: 6,
    EOPNOTSUPP: 102,
    EPERM: 1,
    ESPIPE: 29,
    ESRCH: 3,
    EWOULDBLOCK: 35,
    EXDEV: 18,
    O_APPEND: 0x8,
    O_CREAT: 0x2_00,
    O_DIRECTORY: 0x10_00_00,
    O_EXCL: 0x8_00,
    O_NOFOLLOW: 0x1_00,
    O_NONBLOCK: 0x4,
    O_RDONLY: 0,
    O_RDWR: 2,
    O_WRONLY: 1,
    RENAME_EXCLUSIVE: 4,
    RENAME_SWAP: 2,
};

export function numbersOf(system: KernelName): Numbers {
    return system === 'linux' ? linux : darwin;
}

// invariant: a number is named as the runtime names it, by the first of its names in the order of their letters, so
// that Linux's 11 is EAGAIN and never EWOULDBLOCK, and its 95 ENOTSUP; a number no name holds is named as the real
// kernel names one, and a number below zero is a code the runtime threw that the system has no number for.
export function namedBy(system: KernelName, thrown: readonly string[]): (errno: number) => string {
    const numbers = numbersOf(system);
    const errors = Object.keys(numbers)
        .filter((name) => /^E[A-Z]+$/u.test(name))
        .toSorted();
    return (errno) => {
        if (errno < 0) {
            return thrown[-errno - 1] ?? 'an error the system did not name';
        }
        return errors.find((name) => numbers[name] === errno) ?? 'an error the system did not name';
    };
}
