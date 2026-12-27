import { hostile, overflowing } from '../../contract/errors.ts';
import type { Bounds } from '../../contract/files.ts';
import { crc32 } from './crc.ts';
import { Inflater } from './inflate.ts';
import { clean } from './name.ts';
import { rights } from './rights.ts';
import { tarred } from './tar.ts';
import type { Counting, Entry, Source } from './tar.ts';

export type { Entry };

// value: the bounds an archive is held to when its caller names none: 64 MiB in all, 10,000 entries; one entry may
// take the whole of what is left.
export const defaultArchive = 64 * 1_048_576;
export const defaultEntries = 10_000;

// value: what a reader of an archive's entries counts as it reads: the bounds, the bytes taken, the entries named.
export class Counter implements Counting {
    readonly into: string;
    readonly #most: number;
    readonly #mostEach: number;
    readonly #entries: number;
    #total = 0;
    #count = 0;
    readonly #named = new Set<string>();

    constructor(into: string, bounds: Bounds) {
        this.into = into;
        this.#most = bounds.most !== undefined && bounds.most > 0 ? bounds.most : defaultArchive;
        this.#mostEach = bounds.mostEach ?? 0;
        this.#entries =
            bounds.entries !== undefined && bounds.entries > 0 ? bounds.entries : defaultEntries;
    }

    hostile(why: string): Error {
        return hostile.because(this.into, why);
    }

    // invariant: an entry is counted, then its name judged: no backslash, a clean path under the archive, named once.
    entry(name: string): string {
        this.#count += 1;
        if (this.#count > this.#entries) {
            throw overflowing.because(this.into, 'too many entries');
        }
        const named = name.endsWith('/') ? name.slice(0, -1) : name;
        if (named.includes('\\')) {
            throw this.hostile(`${name}: a name with a backslash`);
        }
        try {
            clean(named);
        } catch {
            throw this.hostile(`${name}: a name that leaves the archive`);
        }
        if (this.#named.has(named)) {
            throw this.hostile(`${name}: written twice`);
        }
        this.#named.add(named);
        return named;
    }

    // invariant: what is read of an entry is held to the bound as it is read: one entry, or what is left in all, and
    // never past it plus one byte.
    take(name: string, body: Source): Uint8Array {
        const left = this.#most - this.#total;
        const each = this.#mostEach <= 0 || left < this.#mostEach ? left : this.#mostEach;
        const data = body(each + 1);
        if (data.length > each) {
            throw overflowing.because(this.into, `${name}: past its bound`);
        }
        this.#total += data.length;
        return data;
    }
}

function u16(bytes: Uint8Array, at: number): number {
    return (bytes[at] ?? 0) + (bytes[at + 1] ?? 0) * 0x1_00;
}

function u32(bytes: Uint8Array, at: number): number {
    return u16(bytes, at) + u16(bytes, at + 2) * 0x1_00_00;
}

function starts(bytes: Uint8Array, prefix: readonly number[]): boolean {
    return prefix.every((byte, at) => bytes[at] === byte);
}

// invariant: the producer must keep each piece unchanged until consumed. Only the last piece can have
// bytes left. Keep a view of those bytes and give the reader its own copy of the bytes it requested.
export function pulled(next: () => Uint8Array | undefined): Source {
    const empty = new Uint8Array();
    let kept: Uint8Array = empty;
    let ended = false;
    return (count) => {
        const parts: Uint8Array[] = [kept];
        let held = kept.length;
        while (held < count && !ended) {
            const piece = next();
            if (piece === undefined) {
                ended = true;
            } else {
                parts.push(piece);
                held += piece.length;
            }
        }
        const whole = new Uint8Array(Math.min(count, held));
        let at = 0;
        for (const part of parts) {
            const take = Math.min(part.length, whole.length - at);
            whole.set(part.subarray(0, take), at);
            kept = take === part.length ? empty : part.subarray(take);
            at += take;
        }
        return whole;
    };
}

function inflating(
    inflater: Inflater,
    hostileOf: (why: string) => Error,
): () => Uint8Array | undefined {
    return () => {
        try {
            return inflater.next();
        } catch (error) {
            throw hostileOf(
                error instanceof Error ? error.message : 'a stream that does not inflate',
            );
        }
    };
}

// value: the mode a zip entry says, as Go reads it: from its Unix bits when Unix or macOS made it, from its MS-DOS
// attributes when a FAT or NTFS system did, a folder too when its name ends in a slash.
function zipMode(
    made: number,
    external: number,
    name: string,
): { readonly folder: boolean; readonly kind: number; readonly perm: number } {
    const creator = Math.floor(made / 0x1_00);
    let kind = 0;
    let perm = 0;
    if (creator === 3 || creator === 19) {
        const unix = Math.floor(external / 0x1_00_00);
        kind = Math.floor(unix / 0o1_0000) % 0o20;
        perm = unix % 0o1000;
    } else if (creator === 0 || creator === 11 || creator === 14) {
        const folder = Math.floor(external / 0x10) % 2 === 1;
        kind = folder ? 0o4 : 0;
        perm = (folder ? 0o777 : 0o666) - (external % 2 === 1 ? 0o222 : 0);
    }
    const folder = kind === 0o4 || name.endsWith('/');
    return { folder, kind: folder ? 0o4 : kind, perm };
}

// value: where the end of a zip's central directory is, searched from its end as Go's reader searches it.
function endOf(archive: Uint8Array, counter: Counter): number {
    for (let at = archive.length - 22; at >= Math.max(0, archive.length - 22 - 0xff_ff); at -= 1) {
        if (
            u32(archive, at) === 0x06_05_4b_50 &&
            at + 22 + u16(archive, at + 20) <= archive.length
        ) {
            return at;
        }
    }
    throw counter.hostile('not a valid zip file');
}

function zipBody(archive: Uint8Array, record: number, counter: Counter, name: string): Source {
    const method = u16(archive, record + 10);
    const sum = u32(archive, record + 16);
    const packed = u32(archive, record + 20);
    const size = u32(archive, record + 24);
    const local = u32(archive, record + 42);
    if (u32(archive, local) !== 0x04_03_4b_50) {
        throw counter.hostile(`${name}: not a valid zip file`);
    }
    const start = local + 30 + u16(archive, local + 26) + u16(archive, local + 28);
    if (start + packed > archive.length || u16(archive, record + 8) % 2 === 1) {
        throw counter.hostile(`${name}: not a valid zip file`);
    }
    const data = archive.subarray(start, start + packed);
    let next: () => Uint8Array | undefined;
    if (method === 0) {
        next = once(data);
    } else if (method === 8) {
        next = inflating(new Inflater(data), (why) => counter.hostile(`${name}: ${why}`));
    } else {
        throw counter.hostile(`${name}: an unsupported compression algorithm`);
    }
    return (count) => {
        const whole = pulled(next)(count);
        if (whole.length > size) {
            throw counter.hostile(`${name}: says more than its size`);
        }
        if (whole.length < count && (whole.length !== size || crc32(whole) !== sum)) {
            throw counter.hostile(`${name}: does not read back as its checksum`);
        }
        return whole;
    };
}

// value: bytes handed as one piece, then nothing.
function once(bytes: Uint8Array): () => Uint8Array | undefined {
    let rest: Uint8Array | undefined = bytes;
    return () => {
        const piece = rest;
        rest = undefined;
        return piece;
    };
}

function zipped(archive: Uint8Array, counter: Counter): readonly Entry[] {
    const end = endOf(archive, counter);
    const count = u16(archive, end + 10);
    let record = u32(archive, end + 16);
    const found: Entry[] = [];
    for (let index = 0; index < count; index += 1) {
        if (u32(archive, record) !== 0x02_01_4b_50) {
            throw counter.hostile('not a valid zip file');
        }
        const length = u16(archive, record + 28);
        const said = new TextDecoder().decode(archive.subarray(record + 46, record + 46 + length));
        const mode = zipMode(u16(archive, record + 4), u32(archive, record + 38), said);
        if (!mode.folder && mode.kind !== 0 && mode.kind !== 0o10) {
            throw counter.hostile(`${said}: no plain file and no folder`);
        }
        const name = counter.entry(said);
        const runs = Math.floor(mode.perm / 0o100) % 2 === 1;
        const bytes = mode.folder
            ? new Uint8Array()
            : counter.take(said, zipBody(archive, record, counter, said));
        found.push({ bytes, folder: mode.folder, mode: rights(mode.perm), name, runs });
        record += 46 + length + u16(archive, record + 30) + u16(archive, record + 32);
    }
    return found;
}

// invariant: a gzip member's header is read as Go's reader reads it: its magic, deflate alone, no reserved flag, and
// its extra field, name, comment and header sum stepped over.
function gunzipped(archive: Uint8Array, counter: Counter): Source {
    const flags = archive[3] ?? 0;
    if (archive[2] !== 8 || flags >= 0x20 || archive.length < 10) {
        throw counter.hostile('gzip: invalid header');
    }
    let at = 10;
    if (Math.floor(flags / 4) % 2 === 1) {
        at += 2 + u16(archive, at);
    }
    for (const bit of [8, 16]) {
        if (Math.floor(flags / bit) % 2 === 1) {
            while (at < archive.length && archive[at] !== 0) {
                at += 1;
            }
            at += 1;
        }
    }
    if (Math.floor(flags / 2) % 2 === 1) {
        at += 2;
    }
    if (at > archive.length) {
        throw counter.hostile('gzip: invalid header');
    }
    return pulled(inflating(new Inflater(archive, at), (why) => counter.hostile(`gzip: ${why}`)));
}

// invariant: an archive is read whole before anything lands, and refused whole: a zip, a tar or a gzipped tar; each
// entry a plain file or a folder under a clean name, none named twice, and what is read held to the bounds as it is
// read, never as a header claims, so a member that lies about its size is stopped at the bound all the same.
export function entries(archive: Uint8Array, into: string, bounds: Bounds): readonly Entry[] {
    const counter = new Counter(into, bounds);
    if (starts(archive, [0x50, 0x4b, 3, 4]) || starts(archive, [0x50, 0x4b, 5, 6])) {
        return zipped(archive, counter);
    }
    if (starts(archive, [0x1f, 0x8b])) {
        return tarred(gunzipped(archive, counter), counter);
    }
    if (archive.length > 262 && new TextDecoder().decode(archive.subarray(257, 262)) === 'ustar') {
        return tarred(pulled(once(archive)), counter);
    }
    throw counter.hostile('it is no zip and no tar');
}
