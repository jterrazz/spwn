// value: what a file described with no door says beyond a stat: when it was made, in nanoseconds since the epoch and 0
// where its disk does not say, when its bytes last changed, in milliseconds, and the device it stands for, when it is
// one (a terminal's, which a session is known by); and the bytes it takes on its disk, left out where nothing counts them.
export type Told = {
    readonly born: bigint;
    readonly mtime: number;
    readonly rdev: bigint;
    readonly takes?: number;
};
