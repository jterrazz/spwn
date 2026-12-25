// value: the bits of permission a copy carries: reading, writing and running for the owner, reading and running for the
// others, so 0755 at most, and never a bit that runs a file as another account.
export function rights(mode: number): number {
    const [owner = '0', ...others] = (mode % 0o1000).toString(8).padStart(3, '0');
    const shut = others.map((digit) =>
        String(Number(digit) - (Math.floor(Number(digit) / 2) % 2) * 2),
    );
    return Number.parseInt([owner, ...shut].join(''), 8);
}

// value: the bits a folder keeps: all of its owner's, reading and running for the others where it gave them.
export function folderRights(mode: number): number {
    return 0o700 + (rights(mode) % 0o100);
}
