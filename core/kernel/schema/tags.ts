import {
    asHex,
    at,
    bytesOf,
    code,
    isAlpha,
    isBlankz,
    isHex,
    need,
    read,
    skip,
} from './characters.ts';
import { widthOf } from './reader.ts';
import { markOf, scannerError, tokenOf } from './scan.ts';
import type { Mark, Scan, Token } from './scan.ts';

const bang = code('!');
const percent = code('%');

const uriMarks = bytesOf(";/?:@&=+$,.!~*'()[]%");

function isUri(byte: number): boolean {
    return isAlpha(byte) || uriMarks.has(byte);
}

// value: one character written as `%xx` octets, read into the bytes of a tag.
function uriEscapes(p: Scan, start: Mark, into: number[]): void {
    let left = 0;
    do {
        need(p, 3);
        if (at(p) !== percent || !isHex(at(p, 1)) || !isHex(at(p, 2))) {
            throw scannerError(p, start, 'did not find URI escaped octet');
        }
        const octet = asHex(at(p, 1)) * 16 + asHex(at(p, 2));
        if (left === 0) {
            left = widthOf(octet);
            if (left === 0) {
                throw scannerError(p, start, 'found an incorrect leading UTF-8 octet');
            }
        } else if (octet < 0x80 || octet >= 0xc0) {
            throw scannerError(p, start, 'found an incorrect trailing UTF-8 octet');
        }
        into.push(octet);
        skip(p);
        skip(p);
        skip(p);
        left--;
    } while (left > 0);
}

// invariant: `yaml_parser_scan_tag_uri`: the head already read, without its `!`, and every character a tag may hold
// after it; a tag that holds nothing is refused.
export function scanTagUri(p: Scan, head: readonly number[], start: Mark): number[] {
    const into = head.slice(1);
    let found = head.length > 0;
    need(p, 1);
    while (isUri(at(p))) {
        if (at(p) === percent) {
            uriEscapes(p, start, into);
        } else {
            read(p, into);
        }
        need(p, 1);
        found = true;
    }
    if (!found) {
        throw scannerError(p, start, 'did not find expected tag URI');
    }
    return into;
}

// invariant: `yaml_parser_scan_tag_handle`: a `!`, the word after it, and a closing `!` when it is written; a
// directive's handle must close.
export function scanTagHandle(p: Scan, directive: boolean, start: Mark): number[] {
    need(p, 1);
    if (at(p) !== bang) {
        throw scannerError(p, start, "did not find expected '!'");
    }
    const into: number[] = [];
    read(p, into);
    need(p, 1);
    while (isAlpha(at(p))) {
        read(p, into);
        need(p, 1);
    }
    if (at(p) === bang) {
        read(p, into);
    } else if (directive && into.length !== 1) {
        throw scannerError(p, start, "did not find expected '!'");
    }
    return into;
}

function shorthand(p: Scan, start: Mark): readonly [readonly number[], readonly number[]] {
    const handle = scanTagHandle(p, false, start);
    if (handle.length > 1 && handle.at(-1) === bang) {
        return [handle, scanTagUri(p, [], start)];
    }
    const suffix = scanTagUri(p, handle, start);
    return suffix.length === 0 ? [[], [bang]] : [[bang], suffix];
}

function verbatim(p: Scan, start: Mark): readonly [readonly number[], readonly number[]] {
    skip(p);
    skip(p);
    const suffix = scanTagUri(p, [], start);
    if (at(p) !== code('>')) {
        throw scannerError(p, start, "did not find the expected '>'");
    }
    skip(p);
    return [[], suffix];
}

// invariant: `yaml_parser_scan_tag`: `!<tag>`, `!suffix`, `!handle!suffix` or `!` alone, and a blank, a line break
// or the end after it.
export function scanTag(p: Scan): Token {
    const start = markOf(p);
    need(p, 2);
    const [handle, suffix] = at(p, 1) === code('<') ? verbatim(p, start) : shorthand(p, start);
    need(p, 1);
    if (!isBlankz(p)) {
        throw scannerError(p, start, 'did not find expected whitespace or line break');
    }
    return tokenOf('tag', start, markOf(p), { suffix, value: handle });
}

const afterAnchor = bytesOf('?:,]}%@`');

// invariant: `yaml_parser_scan_anchor`: `&name` or `*name`, the name letters, digits, `-` and `_` alone, and a blank
// or an indicator after it.
export function scanAnchor(p: Scan, kind: 'alias' | 'anchor'): Token {
    const into: number[] = [];
    const start = markOf(p);
    skip(p);
    need(p, 1);
    while (isAlpha(at(p))) {
        read(p, into);
        need(p, 1);
    }
    const end = markOf(p);
    if (into.length === 0 || !(isBlankz(p) || afterAnchor.has(at(p)))) {
        throw scannerError(p, start, 'did not find expected alphabetic or numeric character');
    }
    return tokenOf(kind, start, end, { value: into });
}
