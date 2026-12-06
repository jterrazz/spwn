import { createHash } from 'node:crypto';

import type { Reach } from './reach.ts';

// value: how many bytes of a descriptor were read, and their sum.
export type Counted = { readonly sum: string; readonly total: number };

// value: the descriptor read, the most bytes read of it, and the name said.
export type Chunked = { readonly fd: number; readonly most: number; readonly name: string };

// invariant: the bytes of a descriptor are read from where its last read left, at most `most`, one chunk at a time,
// each chunk summed as it comes and handed on: no sum of a whole file is made in one step, so a large file never holds
// the engine's one thread longer than a chunk takes.
export async function chunked(
    reach: Reach,
    place: Chunked,
    each: (chunk: Uint8Array) => void,
): Promise<Counted> {
    const { fd, most, name } = place;
    const sum = createHash('sha256');
    let total = 0;
    while (total < most) {
        const chunk = reach.sure(
            name,
            await reach.kernel.boot.read(fd, Math.min(most - total, 1_048_576)),
        );
        if (chunk.length === 0) {
            break;
        }
        sum.update(chunk);
        each(chunk);
        total += chunk.length;
    }
    return { sum: sum.digest('hex'), total };
}
