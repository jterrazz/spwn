import {
    at,
    code,
    isBlank,
    isBreak,
    isBreakz,
    lineFeed,
    need,
    read,
    skip,
    skipLine,
} from './characters.ts';
import { cache } from './reader.ts';
import { commentOf, origin } from './scan.ts';
import type { Mark, Scan, Token } from './scan.ts';

// value: how far go-yaml looks ahead for a comment.
const reach = 512;

const hash = code('#');

// invariant: what stands before the comment is passed, and the comment is read to the end of its line.
function consume(p: Scan, seen: number, text: number[]): void {
    for (;;) {
        need(p, 1);
        if (isBreakz(p)) {
            if (p.index >= seen) {
                return;
            }
            need(p, 2);
            skipLine(p);
        } else if (p.index >= seen) {
            read(p, text);
        } else {
            skip(p);
        }
    }
}

// invariant: `yaml_parser_scan_line_comment`: a look ahead that cannot be read ends the look, and is no refusal
// here; go-yaml leaves the problem on the scan and goes on.
export function scanLineComment(p: Scan, token: Mark): void {
    if (p.newlines > 0) {
        return;
    }
    let peek = 0;
    for (; peek < reach; peek++) {
        if (!cache(p, peek + 1)) {
            return;
        }
        if (!isBlank(p, peek)) {
            break;
        }
    }
    if (peek >= reach || at(p, peek) !== hash) {
        return;
    }
    const start = { column: p.column + peek, index: p.index + peek, line: p.line };
    const text: number[] = [];
    consume(p, p.index + peek, text);
    if (text.length > 0) {
        p.comments.push(commentOf({ line: text, start, token }));
    }
}

type Pass = {
    column: number;
    firstEmpty: boolean;
    readonly footLine: number;
    line: number;
    nextIndent: number;
    peek: number;
    recentEmpty: boolean;
    scan: Mark;
    start: Mark;
    text: number[];
    readonly token: Token | undefined;
    tokenMark: Mark;
};

function passOf(p: Scan, scan: Mark): Pass {
    let token = p.tokens.at(-1);
    if (token?.kind === 'flow-entry' && p.tokens.length > 1) {
        token = p.tokens.at(-2);
    }
    let footLine = -1;
    if (scan.line > 0) {
        footLine = p.line - p.newlines + 1 + (p.newlines === 0 && p.column > 1 ? 1 : 0);
    }
    return {
        column: p.column,
        firstEmpty: p.newlines <= 1,
        footLine,
        line: p.line,
        nextIndent: Math.max(p.indent, 0),
        peek: 0,
        recentEmpty: false,
        scan,
        start: origin,
        text: [],
        token,
        tokenMark: token?.start ?? origin,
    };
}

function here(p: Scan, pass: Pass): Mark {
    return { column: pass.column, index: p.index + pass.peek, line: pass.line };
}

function foot(p: Scan, pass: Pass): void {
    p.comments.push(
        commentOf({
            end: here(p, pass),
            foot: pass.text,
            scan: pass.scan,
            start: pass.start,
            token: pass.tokenMark,
        }),
    );
    pass.scan = here(p, pass);
    pass.tokenMark = pass.scan;
    pass.text = [];
}

function splits(pass: Pass, closeFlow: boolean): boolean {
    const dedented = pass.start.column - 1 < pass.nextIndent;
    const footed = pass.start.line === pass.footLine && pass.token?.kind !== 'value';
    return closeFlow || (pass.firstEmpty && (footed || dedented));
}

// value: whether the look ends at this line's end: a comment before the first empty line is the foot of what stands
// before it, and a later one is the head of what follows.
function lineEnd(p: Scan, pass: Pass, closeFlow: boolean): boolean {
    if (closeFlow || !pass.recentEmpty) {
        if (!splits(pass, closeFlow)) {
            if (pass.text.length > 0 && at(p, pass.peek) !== 0) {
                pass.text.push(lineFeed);
            }
        } else if (pass.text.length > 0) {
            if (pass.start.column - 1 < pass.nextIndent) {
                pass.tokenMark = pass.start;
            }
            foot(p, pass);
        }
    }
    if (!isBreak(p, pass.peek)) {
        return true;
    }
    pass.firstEmpty = false;
    pass.recentEmpty = true;
    pass.column = 0;
    pass.line++;
    return false;
}

function comment(p: Scan, pass: Pass): void {
    if (pass.text.length === 0) {
        pass.start = here(p, pass);
    } else {
        pass.text.push(lineFeed);
    }
    pass.recentEmpty = false;
    consume(p, p.index + pass.peek, pass.text);
    pass.peek = 0;
    pass.column = 0;
    pass.line = p.line;
    pass.nextIndent = Math.max(p.indent, 0);
}

const closers = new Set([code(']'), code('}')]);

// value: whether the look goes on after the byte it stands on.
function step(p: Scan, pass: Pass): boolean {
    pass.column++;
    if (isBlank(p, pass.peek)) {
        return true;
    }
    const closeFlow = p.flowLevel > 0 && closers.has(at(p, pass.peek));
    if (closeFlow || isBreakz(p, pass.peek)) {
        return !lineEnd(p, pass, closeFlow);
    }
    const moved = pass.column - 1 < pass.nextIndent && pass.column !== pass.start.column;
    if (pass.text.length > 0 && moved) {
        foot(p, pass);
    }
    if (at(p, pass.peek) !== hash) {
        return false;
    }
    comment(p, pass);
    return true;
}

// invariant: `yaml_parser_scan_comments`: every comment line from the scan on is read, each kept as the foot of
// what stands before it or the head of what follows, and nothing else is passed.
export function scanComments(p: Scan, scan: Mark): void {
    const pass = passOf(p, scan);
    while (pass.peek < reach && cache(p, pass.peek + 1) && step(p, pass)) {
        pass.peek++;
    }
    if (pass.text.length > 0) {
        p.comments.push(
            commentOf({
                end: { column: pass.column, index: p.index + pass.peek - 1, line: pass.line },
                head: pass.text,
                scan: pass.scan,
                start: pass.start,
                token: pass.start,
            }),
        );
    }
}
