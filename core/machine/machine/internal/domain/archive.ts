import { badPath } from '../../contract/modes.ts';
import { clean, isAbsolute } from './paths.ts';
import { folderRights, rights } from './rights.ts';

// value: one entry of the archive a copy carries: a folder, or a file, its bytes and its bits of permission, by its
// clean path below the folder copied.
export type Entry = {
    readonly bytes: Uint8Array;
    readonly folder: boolean;
    readonly mode: number;
    readonly name: string;
};

const block = 512;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const strict = new TextDecoder('utf-8', { fatal: true });

function octal(value: number, width: number): string {
    return `${value.toString(8).padStart(width - 1, '0')}\0`;
}

function padded(size: number): Uint8Array {
    return new Uint8Array((block - (size % block)) % block);
}

function headerOf(name: string, flag: string, mode: number, size: number): Uint8Array {
    const header = new Uint8Array(block);
    const field = (at: number, width: number, value: string): void => {
        header.set(encoder.encode(value).subarray(0, width), at);
    };
    field(0, 100, name);
    field(100, 8, octal(mode, 8));
    field(108, 8, octal(0, 8));
    field(116, 8, octal(0, 8));
    field(124, 12, octal(size, 12));
    field(136, 12, octal(0, 12));
    field(148, 8, '        ');
    field(156, 1, flag);
    field(257, 8, 'ustar\u000000');
    field(
        148,
        8,
        octal(
            header.reduce((sum, one) => sum + one, 0),
            7,
        ),
    );
    return header;
}

// value: a record of an extended header, `<length> path=<name>\n`, its length counting itself.
function pathRecord(name: string): Uint8Array {
    const body = ` path=${name}\n`;
    const size = encoder.encode(body).length;
    let length = size + String(size).length;
    if (String(length).length !== String(size).length) {
        length += 1;
    }
    return encoder.encode(`${String(length)}${body}`);
}

// value: an archive of folders and files, each under its path, a folder's ending in a slash; a path past the hundred
// bytes of a header goes whole in an extended header before it.
export function archived(entries: readonly Entry[]): Uint8Array {
    const parts: Uint8Array[] = [];
    for (const entry of entries) {
        const name = entry.folder ? `${entry.name}/` : entry.name;
        if (encoder.encode(name).length > 100) {
            const record = pathRecord(name);
            parts.push(
                headerOf('PaxHeader', 'x', 0o644, record.length),
                record,
                padded(record.length),
            );
        }
        const size = entry.folder ? 0 : entry.bytes.length;
        parts.push(headerOf(name, entry.folder ? '5' : '0', entry.mode, size));
        if (size > 0) {
            parts.push(entry.bytes, padded(size));
        }
    }
    parts.push(new Uint8Array(block * 2));
    const whole = new Uint8Array(parts.reduce((sum, one) => sum + one.length, 0));
    let at = 0;
    for (const part of parts) {
        whole.set(part, at);
        at += part.length;
    }
    return whole;
}

function hostile(why: string): Error {
    return badPath.of(`the archive: ${why}`);
}

// invariant: a name that is not text is refused, since it could land under another name alone.
function worded(name: Uint8Array): string {
    try {
        return strict.decode(name);
    } catch {
        throw hostile(`the name ${JSON.stringify(decoder.decode(name))} is not UTF-8`);
    }
}

function text(header: Uint8Array, at: number, width: number): string {
    const field = header.subarray(at, at + width);
    const end = field.indexOf(0);
    return worded(end === -1 ? field : field.subarray(0, end));
}

// invariant: a number of a header is octal, spaces and NULs around it trimmed, or base 256 when its first bit is set;
// anything else refuses the archive.
function numeric(header: Uint8Array, at: number, width: number): number {
    const field = header.subarray(at, at + width);
    const first = field[0] ?? 0;
    if (first >= 0x80) {
        return [...field.subarray(1)].reduce((sum, byte) => sum * 0x1_00 + byte, first - 0x80);
    }
    const digits = decoder.decode(field).replaceAll('\0', ' ').trim();
    if (digits !== '' && !/^[0-7]+$/u.test(digits)) {
        throw hostile('a header is not one');
    }
    return digits === '' ? 0 : Number.parseInt(digits, 8);
}

function summed(header: Uint8Array): void {
    const recorded = numeric(header, 148, 8);
    let unsigned = 0;
    let signed = 0;
    for (const [at, byte] of header.entries()) {
        const counted = at >= 148 && at < 156 ? 0x20 : byte;
        unsigned += counted;
        signed += counted >= 0x80 ? counted - 0x1_00 : counted;
    }
    if (recorded !== unsigned && recorded !== signed) {
        throw hostile('a header is not one');
    }
}

// value: the path an extended header gives the entry after it, when it gives one, each record as long as it says in
// bytes, never in letters.
function extendedPath(body: Uint8Array): string | undefined {
    let rest = body;
    let path: string | undefined;
    while (rest.length > 0) {
        const space = rest.indexOf(0x20);
        const written = decoder.decode(rest.subarray(0, Math.max(space, 0)));
        const length = Number.parseInt(written, 10);
        const record = rest.subarray(space + 1, length);
        if (
            space < 1 ||
            !Number.isSafeInteger(length) ||
            length > rest.length ||
            record.at(-1) !== 0x0a
        ) {
            throw hostile('an extended header is not one');
        }
        if (decoder.decode(record.subarray(0, 5)) === 'path=') {
            path = worded(record.subarray(5, -1));
        }
        rest = rest.subarray(length);
    }
    return path;
}

// value: what an archive read hands each of its entries to: a folder by its name and its bits of permission, `.` the
// folder archived itself; a file by its name, its bytes and its bits.
export type Handed = {
    readonly file: (name: string, bytes: Uint8Array, mode: number) => void;
    readonly folder: (name: string, mode: number) => void;
};

// value: one header of an archive, the bytes after it, and where the next one begins.
type Stored = {
    readonly body: Uint8Array;
    readonly flag: string;
    readonly header: Uint8Array;
    readonly next: number;
};

function recordAt(archive: Uint8Array, at: number): Stored {
    const header = archive.subarray(at, at + block);
    summed(header);
    const size = numeric(header, 124, 12);
    const body = archive.subarray(at + block, at + block + size);
    if (body.length < size) {
        throw hostile('it ends before an entry does');
    }
    const flag = String.fromCodePoint(header[156] ?? 0);
    return { body, flag, header, next: at + block + size + padded(size).length };
}

// value: the name an extended header or a long name carries to the entry after it.
function carriedBy(record: Stored, carried: string | undefined): string | undefined {
    if (record.flag === 'x') {
        return extendedPath(record.body) ?? carried;
    }
    return record.flag === 'L' ? text(record.body, 0, record.body.length) : carried;
}

// invariant: the name an entry was given before it is its name: its own header then holds that name cut at a hundred
// bytes, in the middle of a letter as may be, and is not read.
function nameOf(header: Uint8Array, carried: string | undefined): string {
    if (carried !== undefined) {
        return carried;
    }
    const prefix = text(header, 257, 6) === 'ustar' ? text(header, 345, 155) : '';
    const name = text(header, 0, 100);
    return prefix === '' ? name : `${prefix}/${name}`;
}

function landed(raw: string, record: Stored, handed: Handed): void {
    const name = clean(raw.replace(/\/$/u, ''));
    if (isAbsolute(name) || name === '..' || name.startsWith('../') || name.includes('\0')) {
        throw badPath.of(`${raw}: climbs out of the folder`);
    }
    const kind = record.flag === '\0' ? (raw.endsWith('/') ? '5' : '0') : record.flag;
    if (kind === '5') {
        handed.folder(name, folderRights(numeric(record.header, 100, 8)));
        return;
    }
    if (kind !== '0') {
        throw badPath.of(`${raw}: neither a folder nor a file, a link or a device`);
    }
    handed.file(name, record.body, rights(numeric(record.header, 100, 8)));
}

function ended(archive: Uint8Array, at: number): boolean {
    return (
        at + block > archive.length || archive.subarray(at, at + block).every((byte) => byte === 0)
    );
}

// invariant: each entry of an archive is handed by its clean path below the folder, its root by `.`; a link, a
// device, or a path absolute or that climbs out refuses it whole. An extended header and a long name are carried to
// the entry after them, never taken as entries.
export function entered(archive: Uint8Array, handed: Handed): void {
    let at = 0;
    let carried: string | undefined;
    while (!ended(archive, at)) {
        const record = recordAt(archive, at);
        at = record.next;
        if (['x', 'L', 'g'].includes(record.flag)) {
            carried = carriedBy(record, carried);
        } else {
            landed(nameOf(record.header, carried), record, handed);
            carried = undefined;
        }
    }
    if (at < archive.length && at + block > archive.length) {
        throw hostile('it ends within a header');
    }
}
