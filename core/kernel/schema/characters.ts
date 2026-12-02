import { cache, widthOf } from './reader.ts';
import { HaltError } from './scan.ts';
import type { Scan } from './scan.ts';

export const tab = 0x09;
export const lineFeed = 0x0a;
export const space = 0x20;

export function code(character: string): number {
    return character.codePointAt(0) ?? 0;
}

export function bytesOf(characters: string): Set<number> {
    return new Set(Array.from(characters, code));
}

// invariant: where go-yaml returns false because the input cannot be read further, the scan stops here.
export function need(p: Scan, length: number): void {
    if (!cache(p, length)) {
        throw new HaltError(p.problem);
    }
}

export function at(p: Scan, ahead = 0): number {
    return p.buffer[p.pos + ahead] ?? 0;
}

export function isBlank(p: Scan, ahead = 0): boolean {
    const byte = at(p, ahead);
    return byte === space || byte === tab;
}

// value: a line break as YAML 1.1 counts them: a carriage return, a line feed, the next line (U+0085), the line
// separator (U+2028) and the paragraph separator (U+2029).
export function isBreak(p: Scan, ahead = 0): boolean {
    const byte = at(p, ahead);
    if (byte === 0x0d || byte === lineFeed) {
        return true;
    }
    if (byte === 0xc2) {
        return at(p, ahead + 1) === 0x85;
    }
    const third = at(p, ahead + 2);
    return byte === 0xe2 && at(p, ahead + 1) === 0x80 && (third === 0xa8 || third === 0xa9);
}

export function isBreakz(p: Scan, ahead = 0): boolean {
    return at(p, ahead) === 0 || isBreak(p, ahead);
}

export function isBlankz(p: Scan, ahead = 0): boolean {
    return isBlank(p, ahead) || isBreakz(p, ahead);
}

function within(byte: number, from: string, to: string): boolean {
    return byte >= code(from) && byte <= code(to);
}

export function isDigit(byte: number): boolean {
    return within(byte, '0', '9');
}

export function isAlpha(byte: number): boolean {
    const letter = within(byte, 'A', 'Z') || within(byte, 'a', 'z');
    return letter || isDigit(byte) || byte === code('_') || byte === code('-');
}

export function isHex(byte: number): boolean {
    return isDigit(byte) || within(byte, 'A', 'F') || within(byte, 'a', 'f');
}

export function asHex(byte: number): number {
    if (within(byte, 'A', 'F')) {
        return byte - code('A') + 10;
    }
    return within(byte, 'a', 'f') ? byte - code('a') + 10 : byte - code('0');
}

function isCrlf(p: Scan): boolean {
    return at(p) === 0x0d && at(p, 1) === lineFeed;
}

export function skip(p: Scan): void {
    if (!isBlank(p)) {
        p.newlines = 0;
    }
    p.index++;
    p.column++;
    p.unread--;
    p.pos += widthOf(at(p));
}

export function skipLine(p: Scan): void {
    const crlf = isCrlf(p);
    if (!crlf && !isBreak(p)) {
        return;
    }
    const characters = crlf ? 2 : 1;
    p.index += characters;
    p.unread -= characters;
    p.pos += crlf ? 2 : widthOf(at(p));
    p.column = 0;
    p.line++;
    p.newlines++;
}

// value: the character under the scan copied to the end of a list of bytes, and passed.
export function read(p: Scan, into: number[]): void {
    if (!isBlank(p)) {
        p.newlines = 0;
    }
    const width = widthOf(at(p));
    if (width === 0) {
        throw new HaltError('invalid character sequence');
    }
    for (let k = 0; k < width; k++) {
        into.push(at(p, k));
    }
    p.pos += width;
    p.index++;
    p.column++;
    p.unread--;
}

function breakWidth(p: Scan): number {
    const byte = at(p);
    if (byte === 0x0d || byte === lineFeed) {
        return 1;
    }
    return byte === 0xc2 ? 2 : 3;
}

// value: the line break under the scan copied to a list of bytes and passed: every break is written as a line feed
// but the line and paragraph separators, kept as they are.
export function readLine(p: Scan, into: number[]): void {
    if (!isBreak(p)) {
        return;
    }
    const crlf = isCrlf(p);
    const width = crlf ? 2 : breakWidth(p);
    if (width === 3) {
        into.push(at(p), at(p, 1), at(p, 2));
    } else {
        into.push(lineFeed);
    }
    const characters = crlf ? 2 : 1;
    p.pos += width;
    p.index += characters;
    p.unread -= characters;
    p.column = 0;
    p.line++;
    p.newlines++;
}

export function append(into: number[], from: readonly number[]): void {
    for (const byte of from) {
        into.push(byte);
    }
}

// value: the line break kept between two lines of a folded text: one line feed alone becomes a space, and more
// breaks stay but the first.
export function fold(
    into: number[],
    leading: readonly number[],
    trailing: readonly number[],
): void {
    if (leading[0] !== lineFeed) {
        append(into, leading);
        append(into, trailing);
    } else if (trailing.length === 0) {
        into.push(space);
    } else {
        append(into, trailing);
    }
}

// value: whether the scan stands on `---` or `...` followed by a blank, a break or the end.
export function atIndicator(p: Scan): boolean {
    const first = at(p);
    const marked = first === code('-') || first === code('.');
    return marked && at(p, 1) === first && at(p, 2) === first && isBlankz(p, 3);
}

const decoder = new TextDecoder('utf-8', { ignoreBOM: true });

export function textOf(bytes: readonly number[]): string {
    return decoder.decode(Uint8Array.from(bytes));
}
