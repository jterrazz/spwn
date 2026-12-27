import { deepest, markOf, scannerError, tokenOf } from './scan.ts';
import type { Mark, Scan, SimpleKey, Token, TokenKind } from './scan.ts';

// value: how many tokens read by the parser the queue keeps before it drops them.
const kept = 1024;

export function queued(p: Scan): number {
    return p.tokens.length - p.head;
}

// invariant: `yaml_insert_token`: a token joins the end of the queue, or stands at a place counted from its head.
// The last two tokens written are never dropped, read or not: the comments look back at them.
export function insertToken(p: Scan, at: number, token: Token): void {
    const drop = Math.min(p.head, p.tokens.length - 2);
    if (drop > kept) {
        p.tokens.splice(0, drop);
        p.head -= drop;
    }
    if (at < 0) {
        p.tokens.push(token);
    } else {
        p.tokens.splice(p.head + at, 0, token);
    }
}

function lastKey(p: Scan): SimpleKey {
    const key = p.simpleKeys.at(-1);
    if (key === undefined) {
        throw scannerError(p, markOf(p), 'the scan holds no key');
    }
    return key;
}

// invariant: `yaml_simple_key_is_valid`: a key written without `?` stands on one line, its `:` at most 1,024
// characters after its start; a key the indentation requires and that never meets its `:` is refused.
export function keyValid(p: Scan, key: SimpleKey): boolean {
    if (!key.possible) {
        return false;
    }
    if (key.mark.line < p.line || key.mark.index + 1024 < p.index) {
        if (key.required) {
            throw scannerError(p, key.mark, "could not find expected ':'");
        }
        key.possible = false;
        return false;
    }
    return true;
}

export function removeSimpleKey(p: Scan): void {
    const key = lastKey(p);
    if (!key.possible) {
        return;
    }
    if (key.required) {
        throw scannerError(p, key.mark, "could not find expected ':'");
    }
    key.possible = false;
    p.simpleKeysByToken.delete(key.tokenNumber);
}

export function saveSimpleKey(p: Scan): void {
    if (!p.simpleKeyAllowed) {
        return;
    }
    const key: SimpleKey = {
        mark: markOf(p),
        possible: true,
        required: p.flowLevel === 0 && p.indent === p.column,
        tokenNumber: p.tokensParsed + queued(p),
    };
    removeSimpleKey(p);
    p.simpleKeys[p.simpleKeys.length - 1] = key;
    p.simpleKeysByToken.set(key.tokenNumber, p.simpleKeys.length - 1);
}

export function increaseFlowLevel(p: Scan): void {
    const key: SimpleKey = {
        mark: markOf(p),
        possible: false,
        required: false,
        tokenNumber: p.tokensParsed + queued(p),
    };
    p.simpleKeys.push(key);
    p.flowLevel++;
    if (p.flowLevel > deepest) {
        throw scannerError(p, key.mark, `exceeded max depth of ${String(deepest)}`);
    }
}

export function decreaseFlowLevel(p: Scan): void {
    if (p.flowLevel === 0) {
        return;
    }
    p.flowLevel--;
    const key = p.simpleKeys.pop();
    if (key !== undefined) {
        p.simpleKeysByToken.delete(key.tokenNumber);
    }
}

// invariant: `yaml_parser_roll_indent`: outside brackets, a column past the indentation opens a block, and its
// opening token stands where the block began.
export function rollIndent(p: Scan, kind: TokenKind, mark: Mark, number = -1): void {
    if (p.flowLevel > 0 || p.indent >= mark.column) {
        return;
    }
    p.indents.push(p.indent);
    p.indent = mark.column;
    if (p.indents.length > deepest) {
        throw scannerError(p, lastKey(p).mark, `exceeded max depth of ${String(deepest)}`);
    }
    insertToken(p, number > -1 ? number - p.tokensParsed : number, tokenOf(kind, mark, mark));
}

// value: where a block that ends is said to end: before the comments that follow it at its own indentation, which
// are the foot of what stands above it.
function blockEnd(p: Scan, from: Mark): Mark {
    let mark = from;
    let stop = from.index;
    for (let i = p.comments.length - 1; i >= 0; i--) {
        const comment = p.comments[i];
        if (comment === undefined || comment.end.index < stop) {
            break;
        }
        if (comment.start.column === p.indent + 1) {
            mark = comment.start;
        }
        stop = comment.scan.index;
    }
    return mark;
}

// invariant: `yaml_parser_unroll_indent`: outside brackets, every block indented past a column ends.
export function unrollIndent(p: Scan, column: number, scan: Mark): void {
    if (p.flowLevel > 0) {
        return;
    }
    let mark: Mark = { column: scan.column, index: scan.index - 1, line: scan.line };
    while (p.indent > column) {
        mark = blockEnd(p, mark);
        insertToken(p, -1, tokenOf('block-end', mark, mark));
        p.indent = p.indents.pop() ?? -1;
    }
}
