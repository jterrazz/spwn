import { createHash } from 'node:crypto';

import { interrupted } from '../../contract/errors.ts';
import type { Reach } from './reach.ts';

// value: how many bytes a read of a file, a copy or a sum asks for at a time.
export const chunk = 1_048_576;

// value: the bytes of a descriptor read whole, and their sum.
type Whole = { readonly bytes: Uint8Array; readonly sum: string };

// invariant: a file is read one chunk at a time, so the engine yields between reads. With no parts to keep, every chunk
// is read into one buffer: a chunk of its own for each stays until the runtime collects it, which it may do only once
// the whole file was held. A sum whose `signal` ended stops at the next chunk.
export async function chunks(
    reach: Reach,
    fd: number,
    most: number,
    {
        name,
        parts,
        signal,
    }: {
        readonly name: string;
        readonly parts?: Uint8Array[];
        readonly signal?: AbortSignal;
    },
): Promise<{ total: number; sum: string }> {
    const sum = createHash('sha256');
    const one = parts === undefined ? new Uint8Array(Math.min(most, chunk)) : undefined;
    let total = 0;
    while (total < most) {
        if (signal?.aborted === true) {
            throw interrupted.because(name, 'the context is done');
        }
        const bytes = reach.sure(
            name,
            await reach.kernel.boot.read(fd, Math.min(most - total, chunk), one),
        );
        if (bytes.length === 0) {
            break;
        }
        sum.update(bytes);
        parts?.push(bytes);
        total += bytes.length;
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
