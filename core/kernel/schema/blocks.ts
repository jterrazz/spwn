import {
    append,
    at,
    code,
    isBlank,
    isBreak,
    isBreakz,
    isDigit,
    lineFeed,
    need,
    read,
    readLine,
    skip,
    skipLine,
    space,
    tab,
} from './characters.ts';
import { scanLineComment } from './comments.ts';
import { markOf, scannerError, tokenOf } from './scan.ts';
import type { Mark, Scan, Token } from './scan.ts';

const plus = code('+');
const minus = code('-');
const hash = code('#');

type Block = {
    end: Mark;
    indent: number;
    readonly start: Mark;
    readonly trailing: number[];
};

function chomp(p: Scan): number {
    const byte = at(p);
    if (byte !== plus && byte !== minus) {
        return 0;
    }
    skip(p);
    return byte === plus ? 1 : -1;
}

function increment(p: Scan, start: Mark): number {
    if (!isDigit(at(p))) {
        return 0;
    }
    if (at(p) === code('0')) {
        throw scannerError(p, start, 'found an indentation indicator equal to 0');
    }
    const value = at(p) - code('0');
    skip(p);
    return value;
}

// value: how the last line breaks are kept (`+` all, `-` none) and how far the text is indented, in either order.
function header(p: Scan, start: Mark): readonly [number, number] {
    need(p, 1);
    const first = chomp(p);
    if (first !== 0) {
        need(p, 1);
        return [first, increment(p, start)];
    }
    const indented = increment(p, start);
    if (indented === 0) {
        return [0, 0];
    }
    need(p, 1);
    return [chomp(p), indented];
}

function lineRest(p: Scan, start: Mark): void {
    need(p, 1);
    while (isBlank(p)) {
        skip(p);
        need(p, 1);
    }
    if (at(p) === hash) {
        scanLineComment(p, start);
        while (!isBreakz(p)) {
            skip(p);
            need(p, 1);
        }
    }
    if (!isBreakz(p)) {
        throw scannerError(p, start, 'did not find expected comment or line break');
    }
    if (isBreak(p)) {
        need(p, 2);
        skipLine(p);
    }
}

// invariant: `yaml_parser_scan_block_scalar_breaks`: the indentation and the empty lines before the next line of
// text are passed, and the indentation is settled by the first lines when the header does not give it.
function breaks(p: Scan, block: Block): void {
    block.end = markOf(p);
    let widest = 0;
    for (;;) {
        need(p, 1);
        while ((block.indent === 0 || p.column < block.indent) && at(p) === space) {
            skip(p);
            need(p, 1);
        }
        widest = Math.max(widest, p.column);
        if ((block.indent === 0 || p.column < block.indent) && at(p) === tab) {
            throw scannerError(
                p,
                block.start,
                'found a tab character where an indentation space is expected',
            );
        }
        if (!isBreak(p)) {
            break;
        }
        need(p, 2);
        readLine(p, block.trailing);
        block.end = markOf(p);
    }
    if (block.indent === 0) {
        block.indent = Math.max(widest, p.indent + 1, 1);
    }
}

function lines(p: Scan, block: Block, literal: boolean): readonly [number[], number[]] {
    const text: number[] = [];
    const leadingBreak: number[] = [];
    let leadingBlank = false;
    need(p, 1);
    while (p.column === block.indent && at(p) !== 0) {
        const folds = !literal && !leadingBlank && !isBlank(p) && leadingBreak[0] === lineFeed;
        if (!folds) {
            append(text, leadingBreak);
        } else if (block.trailing.length === 0) {
            text.push(space);
        }
        leadingBreak.length = 0;
        append(text, block.trailing);
        block.trailing.length = 0;
        leadingBlank = isBlank(p);
        while (!isBreakz(p)) {
            read(p, text);
            need(p, 1);
        }
        need(p, 2);
        readLine(p, leadingBreak);
        breaks(p, block);
    }
    return [text, leadingBreak];
}

// invariant: `yaml_parser_scan_block_scalar`: a text written under `|` or `>` is read to the first line indented
// less than it, and its last line break is kept only when the text writes one.
export function scanBlockScalar(p: Scan, literal: boolean): Token {
    const start = markOf(p);
    skip(p);
    const [chomping, indented] = header(p, start);
    lineRest(p, start);
    const block: Block = { end: markOf(p), indent: 0, start, trailing: [] };
    if (indented > 0) {
        block.indent = p.indent >= 0 ? p.indent + indented : indented;
    }
    breaks(p, block);
    const [text, leadingBreak] = lines(p, block, literal);
    if (chomping !== -1) {
        append(text, leadingBreak);
    }
    if (chomping === 1) {
        append(text, block.trailing);
    }
    return tokenOf('scalar', start, block.end, {
        style: literal ? 'literal' : 'folded',
        value: text,
    });
}
