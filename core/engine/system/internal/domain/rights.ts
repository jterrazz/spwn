// value: three bits of permission without the one that writes.
function shut(three: number): number {
    return three - (Math.floor(three / 2) % 2) * 2;
}

// value: the bits a folder carried here keeps: all of its owner's, reading and running for the others where it gave them.
export function folderRights(mode: number): number {
    return 0o700 + (rights(mode) % 0o100);
}

// value: the bits of permission a file carried here keeps: reading, writing and running for its owner, reading and
// running for the others, so 0755 at most, and never a bit that runs it as another account.
export function rights(mode: number): number {
    const owner = Math.floor(mode / 64) % 8;
    const group = Math.floor(mode / 8) % 8;
    return owner * 64 + shut(group) * 8 + shut(mode % 8);
}
