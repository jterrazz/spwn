import type { Context } from '../../../../kernel/confirmation/context.ts';
import { changed, noFile, tooLarge, twoNames } from '../../contract/errors.ts';
import type { Read, Stream, Tail } from '../../contract/files.ts';
import type { Described } from '../../contract/kernel.ts';
import { PastError } from '../../contract/past.ts';
import { rights } from '../domain/rights.ts';
import { chunk, chunks, readAll } from './chunks.ts';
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

// invariant: the end is read from its own place in the file, so what comes before it costs nothing, whatever its size;
// what is written past the length the file had when it was opened is left to the next read.
export async function tailOf(reach: Reach, name: string, most: number): Promise<Tail> {
    return await inspected(reach, name, Number.MAX_SAFE_INTEGER, async ({ fd, stat }) => {
        const bytes = new Uint8Array(Math.min(stat.size, most));
        const from = stat.size - bytes.length;
        let done = 0;
        while (done < bytes.length) {
            const into = bytes.subarray(done, done + chunk);
            const told = await reach.kernel.boot.read(fd, into.length, into, from + done);
            const part = reach.sure(name, told);
            if (part.length === 0) {
                break;
            }
            bytes.set(part, done);
            done += part.length;
        }
        const file = { dev: stat.dev, ino: stat.ino };
        return {
            bytes: bytes.subarray(0, done),
            cut: from > 0,
            mode: rights(stat.mode),
            owner: stat.uid,
            seen: { file, sum: '', there: true },
        };
    });
}

export async function digestFile(
    reach: Reach,
    context: Context,
    name: string,
    most: number,
): Promise<string> {
    return await inspected(reach, name, most, async (file) => {
        const { signal } = context;
        const { sum, total } = await chunks(reach, file.fd, most + 1, { name, signal });
        if (total > most) {
            throw tooLarge.of(name);
        }
        return sum;
    });
}

// value: how many bytes a part of a file holds: a quarter of what a sum reads at a time, since each part is a buffer of
// its own, let go only once the runtime collects it.
const partOf = 256 * 1024;

// value: whether a file is still the one described, as its bytes were then: when they were last written says so, and
// not when its marks last changed, which the opening of a file by an app changes on a Mac.
// invariant: that time is read to the nanosecond where the system says it: two writes of one millisecond are two.
function unwritten(one: Described, other: Described): boolean {
    return (
        one.dev === other.dev &&
        one.ino === other.ino &&
        one.size === other.size &&
        one.mtime === other.mtime &&
        one.wrote?.bytes === other.wrote?.bytes
    );
}

// value: the bytes of a file described before, read in parts, its descriptor let go once the reading ends or is left.
// invariant: what was read is one state of the file, or its reading fails: it is held to what was described once its
// last byte is read, by the descriptor it was read through.
async function* poured(reach: Reach, name: string, seen: Described): AsyncGenerator<Uint8Array> {
    const [dir, base] = await reach.folder(name);
    try {
        const file = await openedFile(reach, dir, base, name);
        if (file === undefined) {
            throw changed.of(name);
        }
        try {
            for (let left = seen.size; left > 0;) {
                const part = reach.sure(
                    name,
                    await reach.kernel.boot.read(file.fd, Math.min(left, partOf)),
                );
                if (part.length === 0) {
                    break;
                }
                left -= part.length;
                yield part;
            }
            if (!unwritten(seen, await reach.fstat(file.fd, name))) {
                throw changed.of(name);
            }
        } finally {
            await reach.close(file.fd);
        }
    } finally {
        await reach.close(dir);
    }
}

export async function streamFile(reach: Reach, name: string, most: number): Promise<Stream> {
    return await inspected(reach, name, most, async ({ stat }) => {
        const parts = (): AsyncIterable<Uint8Array> => poured(reach, name, stat);
        return await Promise.resolve({ mode: rights(stat.mode), parts, size: stat.size });
    });
}
