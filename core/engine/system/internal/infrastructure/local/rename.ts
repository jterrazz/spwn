import { constants, renameat } from './door.ts';
import type { Answer } from './door.ts';

// invariant: the rename a new file and an unpacked folder land by never replaces what is at its name.
export function exclusive(dir: number, from: string, to: string): Answer<undefined> {
    return renameat(dir, from, to, constants.RENAME_EXCLUSIVE);
}

export function swapped(dir: number, one: string, other: string): Answer<undefined> {
    return renameat(dir, one, other, constants.RENAME_SWAP);
}
