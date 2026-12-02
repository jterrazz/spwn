import { badPath } from '../../contract/modes.ts';
import { clean, isAbsolute } from './paths.ts';

// value: one entry of the archive a copy carries: a folder, or a file and its bytes, by its clean path below the
// folder copied.
export type Entry = { readonly bytes: Uint8Array; readonly folder: boolean; readonly name: string };

const block = 512;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function octal(value: number, width: number): string {
    return `${value.toString(8).padStart(width - 1, '0')}\0`;
}

function padded(size: number): Uint8Array {
    return new Uint8Array((block - (size % block)) % block);
}

function headerOf(name: string, flag: string, size: number): Uint8Array {
    const header = new Uint8Array(block);
    const field = (at: number, width: number, value: string): void => {
        header.set(encoder.encode(value).subarray(0, width), at);
    };
    field(0, 100, name);
    field(100, 8, octal(flag === '5' ? 0o755 : 0o644, 8));
    field(108, 8, octal(0, 8));
    field(116, 8, octal(0, 8));
    field(124, 12, octal(size, 12));
    field(136, 12, octal(0, 12));
    field(148, 8, '        ');
    field(156, 1, flag);
    field(257, 8, 'ustar\u000000');
    field(148, 8, octal(header.reduce((sum, one) => sum + one, 0), 7));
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
            parts.push(headerOf('PaxHeader', 'x', record.length), record, padded(record.length));
        }
        const size = entry.folder ? 0 : entry.bytes.length;
        parts.push(headerOf(name, entry.folder ? '5' : '0', size));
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

function text(header: Uint8Array, at: number, width: number): string {
    const field = header.subarray(at, at + width);
    const end = field.indexOf(0);
    return decoder.decode(end === -1 ? field : field.subarray(0, end));
}

function hostile(why: string): Error {
    return badPath.of(`the archive: ${why}`);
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

// value: the path an extended header gives the entry after it, when it gives one.
function extendedPath(body: Uint8Array): string | undefined {
    let rest = decoder.decode(body);
    let path: string | undefined;
    while (rest !== '') {
        const space = rest.indexOf(' ');
        const length = Number.parseInt(rest.slice(0, space), 10);
        const record = rest.slice(space + 1, length);
        if (space < 1 || !Number.isSafeInteger(length) || length > rest.length || !record.endsWith('\n')) {
            throw hostile('an extended header is not one');
        }
        if (record.startsWith('path=')) {
            path = record.slice('path='.length, -1);
        }
        rest = rest.slice(length);
    }
    return path;
}

// invariant: each entry of an archive is handed by its clean path below the folder, a folder to the first, a file to
// the second; its root is skipped, and a link, a device, or a path absolute or that climbs out refuses it whole. An
// extended header and a long name are carried to the entry after them, never taken as entries.
export function entered(
    archive: Uint8Array,
    folder: (name: string) => void,
    file: (name: string, bytes: Uint8Array) => void,
): void {
    let at = 0;
    let carried: string | undefined;
    while (at + block <= archive.length) {
        const header = archive.subarray(at, at + block);
        if (header.every((byte) => byte === 0)) {
            return;
        }
        summed(header);
        const size = numeric(header, 124, 12);
        const body = archive.subarray(at + block, at + block + size);
        if (body.length < size) {
            throw hostile('it ends before an entry does');
        }
        at += block + size + ((block - (size % block)) % block);
        const flag = String.fromCodePoint(header[156] ?? 0);
        if (flag === 'x' || flag === 'L') {
            carried = flag === 'x' ? (extendedPath(body) ?? carried) : text(body, 0, body.length);
            continue;
        }
        if (flag === 'g') {
            continue;
        }
        const prefix = text(header, 257, 6) === 'ustar' ? text(header, 345, 155) : '';
        const raw = carried ?? (prefix === '' ? text(header, 0, 100) : `${prefix}/${text(header, 0, 100)}`);
        carried = undefined;
        landed(raw, flag, body, folder, file);
    }
    if (at !== archive.length) {
        throw hostile('it ends within a header');
    }
}

function landed(
    raw: string,
    flag: string,
    body: Uint8Array,
    folder: (name: string) => void,
    file: (name: string, bytes: Uint8Array) => void,
): void {
    const name = clean(raw.replace(/\/$/u, ''));
    if (isAbsolute(name) || name === '..' || name.startsWith('../') || name.includes('\0')) {
        throw badPath.of(`${raw}: climbs out of the folder`);
    }
    const kind = flag === '\0' ? (raw.endsWith('/') ? '5' : '0') : flag;
    if (kind === '5') {
        if (name !== '.') {
            folder(name);
        }
        return;
    }
    if (kind !== '0') {
        throw badPath.of(`${raw}: neither a folder nor a file, a link or a device`);
    }
    file(name, body);
}
