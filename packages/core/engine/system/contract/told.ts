// value: what a file described with no door says beyond a stat: when it was made, in nanoseconds since the epoch and 0
// where its disk does not say, when its bytes last changed, in milliseconds, and the device it stands for, when it is
// one (a terminal's, which a session is known by); the bytes it takes on its disk, left out where nothing counts them;
// and, in nanoseconds, when its bytes were last written, which its owner can set to any time, and when anything of it
// last changed, that time included, which only the system sets: both left out where nothing says them.
export type Told = {
    readonly born: bigint;
    readonly mtime: number;
    readonly rdev: bigint;
    readonly takes?: number;
    readonly wrote?: { readonly bytes: bigint; readonly file: bigint };
};
