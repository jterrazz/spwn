import type { Answer, Door } from './door.ts';

// invariant: the rename a new file and an unpacked folder land by never replaces what is at its name.
export function exclusive(door: Door, dir: number, from: string, to: string): Answer<undefined> {
    return door.renameat(dir, from, to, door.constants.RENAME_EXCLUSIVE);
}

export function swapped(door: Door, dir: number, one: string, other: string): Answer<undefined> {
    return door.renameat(dir, one, other, door.constants.RENAME_SWAP);
}
