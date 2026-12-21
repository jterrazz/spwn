import { createHash } from 'node:crypto';

import type { Reach } from './reach.ts';

// value: the bytes of a descriptor read whole, and their sum.
type Whole = { readonly bytes: Uint8Array; readonly sum: string };

// invariant: the bytes of a descriptor are read from where its last read left, at most `most`, one chunk at a time,
// each chunk summed as it comes: no sum of a whole file is made in one step, so a large file never holds the engine's
// one thread longer than a chunk takes.
export async function chunks(
    reach: Reach,
    fd: number,
    most: number,
    { name, parts }: { readonly name: string; readonly parts?: Uint8Array[] },
): Promise<{ total: number; sum: string }> {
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
        parts?.push(chunk);
        total += chunk.length;
    }
    return { total, sum: sum.digest('hex') };
}

export async function readAll(
    reach: Reach,
    fd: number,
    most: number,
    name: string,
): Promise<Whole> {
    const parts: Uint8Array[] = [];
    const { total, sum } = await chunks(reach, fd, most, { name, parts });
    const whole = new Uint8Array(total);
    let at = 0;
    for (const part of parts) {
        whole.set(part, at);
        at += part.length;
    }
    return { bytes: whole, sum };
}
