import { noFile, tooLarge, twoNames } from '../../contract/errors.ts';
import type { Read, Stream } from '../../contract/files.ts';
import { PastError } from '../../contract/past.ts';
import { rights } from '../domain/rights.ts';
import { chunks, readAll } from './chunks.ts';
import { openedFile } from './named.ts';
import type { Opened } from './named.ts';
import type { Reach } from './reach.ts';

// invariant: a file read whole, summed or read in parts is one of a single name, reached with no link followed, and
// refused past most before it is read.
async function inspected<T>(
    reach: Reach,
    name: string,
    most: number,
    read: (file: Opened) => Promise<T>,
): Promise<T> {
    const [dir, base] = await reach.folder(name);
    try {
        const file = await openedFile(reach, dir, base, name);
        if (file === undefined) {
            throw noFile.of(name);
        }
        try {
            if (file.stat.nlink > 1) {
                throw twoNames.of(name);
            }
            if (file.stat.size > most) {
                throw tooLarge.because(name, new PastError(file.stat.size, most));
            }
            return await read(file);
        } finally {
            await reach.close(file.fd);
        }
    } finally {
        await reach.close(dir);
    }
}

export async function sizeOf(reach: Reach, name: string): Promise<number> {
    return await inspected(
        reach,
        name,
        Number.MAX_SAFE_INTEGER,
        async (file) => await Promise.resolve(file.stat.size),
    );
}

export async function readFile(reach: Reach, name: string, most: number): Promise<Read> {
    return await inspected(reach, name, most, async (file) => {
        const data = await readAll(reach, file.fd, most + 1, name);
        if (data.bytes.length > most) {
            throw tooLarge.of(name);
        }
        return {
            bytes: data.bytes,
            mode: rights(file.stat.mode),
            owner: file.stat.uid,
            seen: { sum: data.sum, there: true },
        };
    });
}

export async function digestFile(reach: Reach, name: string, most: number): Promise<string> {
    return await inspected(reach, name, most, async (file) => {
        const { sum, total } = await chunks(reach, file.fd, most + 1, { name });
        if (total > most) {
            throw tooLarge.of(name);
        }
        return sum;
    });
}

// value: how many bytes a part of a file holds: a quarter of what a sum reads at a time, since each part is a buffer of
// its own, let go only once the runtime collects it.
const partOf = 256 * 1024;

// value: the first bytes of a file, up to most, read in parts, its descriptor let go once the reading
// ends or is left.
async function* poured(reach: Reach, name: string, most: number): AsyncGenerator<Uint8Array> {
    const [dir, base] = await reach.folder(name);
    try {
        const file = await openedFile(reach, dir, base, name);
        if (file === undefined) {
            throw noFile.of(name);
        }
        try {
            for (let left = most; left > 0;) {
                const part = reach.sure(
                    name,
                    await reach.kernel.boot.read(file.fd, Math.min(left, partOf)),
                );
                if (part.length === 0) {
                    return;
                }
                left -= part.length;
                yield part;
            }
        } finally {
            await reach.close(file.fd);
        }
    } finally {
        await reach.close(dir);
    }
}

export async function streamFile(reach: Reach, name: string, most: number): Promise<Stream> {
    return await inspected(reach, name, most, async (file) => {
        const { sum, total } = await chunks(reach, file.fd, most + 1, { name });
        if (total > most) {
            throw tooLarge.of(name);
        }
        const mode = rights(file.stat.mode);
        return { mode, parts: () => poured(reach, name, total), size: total, sum };
    });
}
