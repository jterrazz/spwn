import {
    append,
    asHex,
    at,
    atIndicator,
    code,
    fold,
    isBlank,
    isBlankz,
    isBreak,
    isHex,
    need,
    read,
    readLine,
    skip,
    skipLine,
} from './characters.ts';
import { encoded } from './reader.ts';
import { markOf, scannerError, tokenOf } from './scan.ts';
import type { Mark, Scan, Token } from './scan.ts';

// value: what a text gathers while it is scanned: its bytes, the first line break after a word, the breaks after
// it, the blanks after a word, and whether a line break was passed since the last word.
export type Gathered = {
    leading: boolean;
    readonly leadingBreak: number[];
    readonly text: number[];
    readonly trailingBreaks: number[];
    readonly whitespaces: number[];
};

export function gathered(): Gathered {
    return { leading: false, leadingBreak: [], text: [], trailingBreaks: [], whitespaces: [] };
}

// invariant: the blanks and the line breaks after a word are passed: the blanks before the first break are kept, the
// first break and the later ones apart, and the blanks after a break dropped.
export function blank(p: Scan, into: Gathered): void {
    if (isBlank(p)) {
        if (into.leading) {
            skip(p);
        } else {
            read(p, into.whitespaces);
        }
        return;
    }
    need(p, 2);
    if (into.leading) {
        readLine(p, into.trailingBreaks);
    } else {
        into.whitespaces.length = 0;
        readLine(p, into.leadingBreak);
        into.leading = true;
    }
}

// value: the blanks gathered since the last word, written before the next one: the line breaks folded, or the blanks
// as they were.
export function joined(into: Gathered): void {
    if (into.leading) {
        fold(into.text, into.leadingBreak, into.trailingBreaks);
        into.trailingBreaks.length = 0;
        into.leadingBreak.length = 0;
    } else if (into.whitespaces.length > 0) {
        append(into.text, into.whitespaces);
        into.whitespaces.length = 0;
    }
}

const single = code("'");
const double = code('"');
const backslash = code('\\');

const escapes = new Map<number, readonly number[]>([
    [code('0'), [0x00]],
    [code('a'), [0x07]],
    [code('b'), [0x08]],
    [code('t'), [0x09]],
    [0x09, [0x09]],
    [code('n'), [0x0a]],
    [code('v'), [0x0b]],
    [code('f'), [0x0c]],
    [code('r'), [0x0d]],
    [code('e'), [0x1b]],
    [code(' '), [0x20]],
    [double, [double]],
    [single, [single]],
    [backslash, [backslash]],
    [code('N'), [0xc2, 0x85]],
    [code('_'), [0xc2, 0xa0]],
    [code('L'), [0xe2, 0x80, 0xa8]],
    [code('P'), [0xe2, 0x80, 0xa9]],
]);

const coded = new Map([
    [code('x'), 2],
    [code('u'), 4],
    [code('U'), 8],
]);

function codePoint(p: Scan, length: number, start: Mark): number {
    need(p, length);
    let value = 0;
    for (let k = 0; k < length; k++) {
        if (!isHex(at(p, k))) {
            throw scannerError(p, start, 'did not find expected hexdecimal number');
        }
        value = value * 16 + asHex(at(p, k));
    }
    if ((value >= 0xd8_00 && value <= 0xdf_ff) || value > 0x10_ff_ff) {
        throw scannerError(p, start, 'found invalid Unicode character escape code');
    }
    return value;
}

function escape(p: Scan, text: number[], start: Mark): void {
    const written = at(p, 1);
    const length = coded.get(written) ?? 0;
    const plain = escapes.get(written);
    if (plain === undefined && length === 0) {
        throw scannerError(p, start, 'found unknown escape character');
    }
    append(text, plain ?? []);
    skip(p);
    skip(p);
    if (length > 0) {
        encoded(codePoint(p, length, start), text);
        for (let k = 0; k < length; k++) {
            skip(p);
        }
    }
}

// value: whether the word ends at this byte; an escaped line break ends it as a blank does.
function doubleEnds(p: Scan, into: Gathered, start: Mark): boolean {
    const byte = at(p);
    if (byte === double) {
        return true;
    }
    if (byte !== backslash) {
        read(p, into.text);
        return false;
    }
    if (isBreak(p, 1)) {
        need(p, 3);
        skip(p);
        skipLine(p);
        into.leading = true;
        return true;
    }
    escape(p, into.text, start);
    return false;
}

function singleEnds(p: Scan, into: Gathered): boolean {
    if (at(p) !== single) {
        read(p, into.text);
        return false;
    }
    if (at(p, 1) !== single) {
        return true;
    }
    into.text.push(single);
    skip(p);
    skip(p);
    return false;
}

function word(p: Scan, into: Gathered, quote: number, start: Mark): void {
    while (!isBlankz(p)) {
        const ends = quote === single ? singleEnds(p, into) : doubleEnds(p, into, start);
        if (ends) {
            return;
        }
        need(p, 2);
    }
}

// invariant: `yaml_parser_scan_flow_scalar`: a quoted text is read to its closing quote over as many lines as it is
// written on, its line breaks folded; the end of the text or a document mark at the start of a line refuses it.
export function scanFlowScalar(p: Scan, quote: number): Token {
    const start = markOf(p);
    skip(p);
    const into = gathered();
    for (;;) {
        need(p, 4);
        if (p.column === 0 && atIndicator(p)) {
            throw scannerError(p, start, 'found unexpected document indicator');
        }
        if (at(p) === 0) {
            throw scannerError(p, start, 'found unexpected end of stream');
        }
        into.leading = false;
        word(p, into, quote, start);
        need(p, 1);
        if (at(p) === quote) {
            break;
        }
        while (isBlank(p) || isBreak(p)) {
            blank(p, into);
            need(p, 1);
        }
        joined(into);
    }
    skip(p);
    return tokenOf('scalar', start, markOf(p), {
        style: quote === single ? 'single' : 'double',
        value: into.text,
    });
}
