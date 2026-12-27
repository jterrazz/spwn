import { rights } from './rights.ts';

// value: bytes taken from a stream as its reader asks: at most so many, fewer once it ended.
export type Source = (count: number) => Uint8Array;

// value: one entry of an archive, read whole: its clean name, whether it is a folder, its bytes, whether it runs and
// its bits of permission, 0755 at most.
export type Entry = {
    readonly bytes: Uint8Array;
    readonly folder: boolean;
    readonly mode: number;
    readonly name: string;
    readonly runs: boolean;
};

// value: what judges an archive's entries as they are read: their names, their bytes against the bounds, and the
// refusal of an archive that is no archive.
export type Counting = {
    readonly entry: (name: string) => string;
    readonly hostile: (why: string) => Error;
    readonly take: (name: string, body: Source) => Uint8Array;
};

const block = 512;
const special = 1_048_576;
const decoder = new TextDecoder();

function text(header: Uint8Array, at: number, width: number): string {
    const field = header.subarray(at, at + width);
    const end = field.indexOf(0);
    return decoder.decode(end === -1 ? field : field.subarray(0, end));
}

// invariant: a number of a header is octal, spaces and NULs around it trimmed, or base 256 when its first bit is set,
// as Go reads it; anything else refuses the archive.
function numeric(header: Uint8Array, at: number, width: number, counting: Counting): number {
    const field = header.subarray(at, at + width);
    const first = field[0] ?? 0;
    if (first >= 0x80) {
        return [...field.subarray(1)].reduce((sum, byte) => sum * 0x1_00 + byte, first - 0x80);
    }
    const digits = decoder.decode(field).replaceAll('\0', ' ').trim();
    if (digits === '') {
        return 0;
    }
    if (!/^[0-7]+$/u.test(digits)) {
        throw counting.hostile('archive/tar: invalid header');
    }
    return Number.parseInt(digits, 8);
}

function summed(header: Uint8Array, counting: Counting): void {
    const recorded = numeric(header, 148, 8, counting);
    let unsigned = 0;
    let signed = 0;
    for (const [at, byte] of header.entries()) {
        const counted = at >= 148 && at < 156 ? 0x20 : byte;
        unsigned += counted;
        signed += counted >= 0x80 ? counted - 0x1_00 : counted;
    }
    if (recorded !== unsigned && recorded !== signed) {
        throw counting.hostile('archive/tar: invalid header');
    }
}

// value: the records of an extended header, `<length> <key>=<value>\n` each, as Go reads them.
function records(body: Uint8Array, counting: Counting): ReadonlyMap<string, string> {
    const read = new Map<string, string>();
    let rest = decoder.decode(body);
    while (rest !== '') {
        const space = rest.indexOf(' ');
        const length = Number.parseInt(rest.slice(0, space), 10);
        const record = rest.slice(space + 1, length);
        const equals = record.indexOf('=');
        if (
            space < 1 ||
            !Number.isSafeInteger(length) ||
            length > rest.length ||
            !record.endsWith('\n') ||
            equals < 1
        ) {
            throw counting.hostile('archive/tar: invalid header');
        }
        read.set(record.slice(0, equals), record.slice(equals + 1, -1));
        rest = rest.slice(length);
    }
    return read;
}

function padding(size: number): number {
    return (block - (size % block)) % block;
}

// value: so many bytes of the stream, refused when it ends before them.
function exactly(read: Source, count: number, counting: Counting): Uint8Array {
    const told = read(count);
    if (told.length < count) {
        throw counting.hostile('archive/tar: unexpected EOF');
    }
    return told;
}

function skipped(read: Source, count: number, counting: Counting): void {
    for (let left = count; left > 0;) {
        const step = Math.min(left, 65_536);
        exactly(read, step, counting);
        left -= step;
    }
}

// value: what a header says of its entry: its name, its size, its kind and its mode.
type Said = {
    readonly flag: string;
    readonly mode: number;
    readonly name: string;
    readonly size: number;
};

function headed(header: Uint8Array, counting: Counting): Said {
    summed(header, counting);
    const magic = text(header, 257, 6);
    const prefix = magic === 'ustar' && text(header, 263, 2) === '00' ? text(header, 345, 155) : '';
    const name = text(header, 0, 100);
    return {
        flag: String.fromCodePoint(header[156] ?? 0),
        mode: numeric(header, 100, 8, counting),
        name: prefix === '' ? name : `${prefix}/${name}`,
        size: numeric(header, 124, 12, counting),
    };
}

// value: what the headers before an entry say of it: an extended header's records, a GNU long name.
type Carried = {
    readonly extended: ReadonlyMap<string, string>;
    readonly long: string | undefined;
};

const nothing: Carried = { extended: new Map(), long: undefined };

// invariant: an extended header, a global one and a GNU long name are taken as Go takes them, never as entries: what
// they say is carried to the entry after them.
function carried(read: Source, entry: Said, before: Carried, counting: Counting): Carried {
    if (entry.size > special) {
        throw counting.hostile('archive/tar: header too large');
    }
    const body = exactly(read, entry.size, counting);
    skipped(read, padding(entry.size), counting);
    if (entry.flag === 'x') {
        return { ...before, extended: records(body, counting) };
    }
    return entry.flag === 'L' ? { ...before, long: text(body, 0, body.length) } : before;
}

// invariant: an entry is a plain file or a folder, judged, its bytes held to the bounds as they are read, and what is
// past them stepped over.
function member(read: Source, entry: Said, carry: Carried, counting: Counting): Entry {
    const name = carry.extended.get('path') ?? carry.long ?? entry.name;
    const size = carry.extended.has('size') ? Number(carry.extended.get('size')) : entry.size;
    if (!Number.isSafeInteger(size) || size < 0) {
        throw counting.hostile('archive/tar: invalid header');
    }
    const flag = entry.flag === '\0' ? (name.endsWith('/') ? '5' : '0') : entry.flag;
    if (flag !== '0' && flag !== '5') {
        throw counting.hostile(`${name}: no plain file and no folder`);
    }
    const named = counting.entry(name);
    let taken = 0;
    const bytes =
        flag === '5'
            ? new Uint8Array()
            : counting.take(name, (count) => {
                  const told = exactly(read, Math.min(count, size - taken), counting);
                  taken += told.length;
                  return told;
              });
    skipped(read, size - taken + padding(size), counting);
    return {
        bytes,
        folder: flag === '5',
        mode: rights(entry.mode),
        name: named,
        runs: Math.floor(entry.mode / 0o100) % 2 === 1,
    };
}

// invariant: a tar is read header by header to its end; the end is the stream's end or a block of zeros.
export function tarred(read: Source, counting: Counting): readonly Entry[] {
    const entries: Entry[] = [];
    let carry = nothing;
    for (let header = read(block); header.some((byte) => byte !== 0); header = read(block)) {
        if (header.length < block) {
            throw counting.hostile('archive/tar: unexpected EOF');
        }
        const entry = headed(header, counting);
        if (['x', 'g', 'L', 'K'].includes(entry.flag)) {
            carry = carried(read, entry, carry, counting);
        } else {
            entries.push(member(read, entry, carry, counting));
            carry = nothing;
        }
    }
    return entries;
}
