import {
    at,
    atIndicator,
    bytesOf,
    code,
    isBlank,
    isBlankz,
    isBreak,
    need,
    read,
    tab,
} from './characters.ts';
import { blank, gathered, joined } from './quoted.ts';
import type { Gathered } from './quoted.ts';
import { markOf, scannerError, tokenOf } from './scan.ts';
import type { Mark, Scan, Token } from './scan.ts';

const colon = code(':');
const hash = code('#');

// value: what ends a plain word inside brackets, wherever it stands in the word.
const flowEnders = bytesOf(',?[]{}');

function ends(p: Scan): boolean {
    const byte = at(p);
    return (byte === colon && isBlankz(p, 1)) || (p.flowLevel > 0 && flowEnders.has(byte));
}

// value: where the last word read ends.
function words(p: Scan, into: Gathered, end: Mark): Mark {
    let last = end;
    while (!isBlankz(p) && !ends(p)) {
        joined(into);
        into.leading = false;
        read(p, into.text);
        last = markOf(p);
        need(p, 2);
    }
    return last;
}

function blanks(p: Scan, into: Gathered, start: Mark): void {
    need(p, 1);
    while (isBlank(p) || isBreak(p)) {
        if (into.leading && p.column <= p.indent && at(p) === tab) {
            throw scannerError(p, start, 'found a tab character that violates indentation');
        }
        blank(p, into);
        need(p, 1);
    }
}

// invariant: `yaml_parser_scan_plain_scalar`: a plain text is read over as many lines as it holds at its
// indentation, their breaks folded; a `#`, a `: `, a document mark or, inside brackets, an indicator ends it.
export function scanPlainScalar(p: Scan): Token {
    const into = gathered();
    const indent = p.indent + 1;
    const start = markOf(p);
    let end = start;
    for (;;) {
        need(p, 4);
        if ((p.column === 0 && atIndicator(p)) || at(p) === hash) {
            break;
        }
        end = words(p, into, end);
        if (!isBlank(p) && !isBreak(p)) {
            break;
        }
        blanks(p, into, start);
        if (p.flowLevel === 0 && p.column < indent) {
            break;
        }
    }
    if (into.leading) {
        p.simpleKeyAllowed = true;
    }
    return tokenOf('scalar', start, end, { value: into.text });
}
