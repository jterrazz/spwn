import type { Scan } from './scan.ts';

// value: how many bytes go-yaml reads from its input at a time: a bad byte is refused only when its window is
// decoded, so the window decides which of two faults a text is refused for.
const window = 512;

const waiting = -1;
const refused = -2;

function refuse(p: Scan, problem: string): number {
    p.error = 'reader';
    p.problem = problem;
    return refused;
}

function fill(p: Scan): void {
    const full = p.rawPos === p.rawStart && p.rawEnd - p.rawPos === window;
    if (p.eof || full) {
        return;
    }
    p.rawStart = p.rawPos;
    if (p.rawEnd >= p.raw.length) {
        p.eof = true;
        return;
    }
    p.rawEnd = Math.min(p.raw.length, p.rawStart + window);
}

function rawAt(p: Scan, ahead: number): number {
    const at = p.rawPos + ahead;
    return at < p.rawEnd ? (p.raw[at] ?? 0) : -1;
}

function determineEncoding(p: Scan): void {
    while (!p.eof && p.rawEnd - p.rawPos < 3) {
        fill(p);
    }
    const [first, second, third] = [rawAt(p, 0), rawAt(p, 1), rawAt(p, 2)];
    p.encoding = 'utf8';
    if (first === 0xff && second === 0xfe) {
        p.encoding = 'utf16le';
        p.rawPos += 2;
    } else if (first === 0xfe && second === 0xff) {
        p.encoding = 'utf16be';
        p.rawPos += 2;
    } else if (first === 0xef && second === 0xbb && third === 0xbf) {
        p.rawPos += 3;
    }
}

const leads = [
    [0x00, 0x80, 1],
    [0xc0, 0xe0, 2],
    [0xe0, 0xf0, 3],
    [0xf0, 0xf8, 4],
] as const;

export function widthOf(octet: number): number {
    for (const [from, to, width] of leads) {
        if (octet >= from && octet < to) {
            return width;
        }
    }
    return 0;
}

function leadOf(octet: number, width: number): number {
    return octet - (leads[width - 1]?.[0] ?? 0);
}

const least = [0, 0, 0x80, 0x8_00, 0x1_00_00];

function unicode(value: number): boolean {
    return !(value >= 0xd8_00 && value <= 0xdf_ff) && value <= 0x10_ff_ff;
}

// value: the next character of a UTF-8 input and its width left on the scan, or that the window ends inside it, or
// that it is refused, in go-yaml's words.
function utf8(p: Scan): number {
    const octet = rawAt(p, 0);
    const width = widthOf(octet);
    if (width === 0) {
        return refuse(p, 'invalid leading UTF-8 octet');
    }
    if (width > p.rawEnd - p.rawPos) {
        return p.eof ? refuse(p, 'incomplete UTF-8 octet sequence') : waiting;
    }
    let value = leadOf(octet, width);
    for (let k = 1; k < width; k++) {
        const trailing = rawAt(p, k);
        if (trailing < 0x80 || trailing >= 0xc0) {
            return refuse(p, 'invalid trailing UTF-8 octet');
        }
        value = value * 64 + (trailing - 0x80);
    }
    if (value < (least[width] ?? 0)) {
        return refuse(p, 'invalid length of a UTF-8 sequence');
    }
    p.width = width;
    return unicode(value) ? value : refuse(p, 'invalid Unicode character');
}

function unit(p: Scan, ahead: number): number {
    const [low, high] = p.encoding === 'utf16le' ? [0, 1] : [1, 0];
    return rawAt(p, ahead + low) + rawAt(p, ahead + high) * 256;
}

function surrogate(value: number, from: number): boolean {
    return value >= from && value < from + 0x4_00;
}

function utf16(p: Scan): number {
    const unread = p.rawEnd - p.rawPos;
    if (unread < 2) {
        return p.eof ? refuse(p, 'incomplete UTF-16 character') : waiting;
    }
    const value = unit(p, 0);
    if (surrogate(value, 0xdc_00)) {
        return refuse(p, 'unexpected low surrogate area');
    }
    p.width = 2;
    if (!surrogate(value, 0xd8_00)) {
        return value;
    }
    if (unread < 4) {
        return p.eof ? refuse(p, 'incomplete UTF-16 surrogate pair') : waiting;
    }
    const second = unit(p, 2);
    if (!surrogate(second, 0xdc_00)) {
        return refuse(p, 'expected low surrogate area');
    }
    p.width = 4;
    return 0x1_00_00 + (value - 0xd8_00) * 0x4_00 + (second - 0xdc_00);
}

const allowed = [
    [0x09, 0x0a],
    [0x0d, 0x0d],
    [0x20, 0x7e],
    [0x85, 0x85],
    [0xa0, 0xd7_ff],
    [0xe0_00, 0xff_fd],
    [0x1_00_00, 0x10_ff_ff],
] as const;

function allowedCharacter(value: number): boolean {
    for (const [from, to] of allowed) {
        if (value >= from && value <= to) {
            return true;
        }
    }
    return false;
}

// value: a character written as UTF-8 at the end of a list of bytes.
export function encoded(value: number, into: number[]): void {
    if (value <= 0x7f) {
        into.push(value);
    } else if (value <= 0x7_ff) {
        into.push(0xc0 + Math.floor(value / 64), 0x80 + (value % 64));
    } else if (value <= 0xff_ff) {
        into.push(
            0xe0 + Math.floor(value / 4096),
            0x80 + (Math.floor(value / 64) % 64),
            0x80 + (value % 64),
        );
    } else {
        into.push(
            0xf0 + Math.floor(value / 262_144),
            0x80 + (Math.floor(value / 4096) % 64),
            0x80 + (Math.floor(value / 64) % 64),
            0x80 + (value % 64),
        );
    }
}

function put(p: Scan, value: number): void {
    const bytes: number[] = [];
    encoded(value, bytes);
    p.buffer.set(bytes, p.filled);
    p.filled += bytes.length;
}

// invariant: the whole window is decoded, or nothing more of it once a character is refused or cut by its end.
function decodeWindow(p: Scan): boolean {
    while (p.rawPos !== p.rawEnd) {
        const value = p.encoding === 'utf8' ? utf8(p) : utf16(p);
        if (value === refused) {
            return false;
        }
        if (value === waiting) {
            return true;
        }
        if (!allowedCharacter(value)) {
            refuse(p, 'control characters are not allowed');
            return false;
        }
        p.rawPos += p.width;
        if (value <= 0x7f) {
            p.buffer[p.filled] = value;
            p.filled++;
        } else {
            put(p, value);
        }
        p.unread++;
    }
    return true;
}

// invariant: `yaml_parser_update_buffer`: after it answers yes, the characters asked for can be read, the end of
// the input reading as NUL; after it answers no, the problem is on the scan.
function update(p: Scan, length: number): boolean {
    if (p.encoding === 'any') {
        determineEncoding(p);
    }
    p.base = p.pos;
    let first = true;
    while (p.unread < length) {
        if (!first || p.rawPos === p.rawEnd) {
            fill(p);
        }
        first = false;
        if (!decodeWindow(p)) {
            return false;
        }
        if (p.eof) {
            p.unread++;
            break;
        }
    }
    return true;
}

export function cache(p: Scan, length: number): boolean {
    return p.unread >= length || update(p, length);
}
