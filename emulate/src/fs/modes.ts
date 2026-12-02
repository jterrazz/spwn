// value: whether a flag, one bit, is among the flags given.
export function has(flags: number, flag: number): boolean {
    return flag !== 0 && Math.floor(flags / flag) % 2 === 1;
}

// value: a mode with the bits of a mask taken out of it, as a mask of the process takes them out of a file it makes.
export function without(mode: number, mask: number): number {
    let kept = 0;
    for (let bit = 1; bit <= 0o4000; bit *= 2) {
        if (has(mode, bit) && !has(mask, bit)) {
            kept += bit;
        }
    }
    return kept;
}

// value: the mode a link is made at: every bit on Linux, every bit the mask leaves on Darwin.
export function linkMode(system: string, umask: number): number {
    return system === 'darwin' ? without(0o777, umask) : 0o777;
}
