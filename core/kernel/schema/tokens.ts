import {
    at,
    atIndicator,
    bytesOf,
    code,
    isBlank,
    isBlankz,
    isBreak,
    need,
    skip,
    skipLine,
    space,
    tab,
} from './characters.ts';
import { scanComments, scanLineComment } from './comments.ts';
import {
    fetchAnchor,
    fetchBlockEntry,
    fetchBlockScalar,
    fetchDirective,
    fetchDocumentIndicator,
    fetchFlowCollectionEnd,
    fetchFlowCollectionStart,
    fetchFlowEntry,
    fetchFlowScalar,
    fetchKey,
    fetchPlainScalar,
    fetchStreamEnd,
    fetchStreamStart,
    fetchTag,
    fetchValue,
} from './fetch.ts';
import { keyValid, queued, unrollIndent } from './queue.ts';
import { commentOf, markOf, scannerError } from './scan.ts';
import type { Mark, Scan, Token } from './scan.ts';

const hash = code('#');
const minus = code('-');
const colon = code(':');
const question = code('?');

function atBom(p: Scan): boolean {
    const { base, buffer } = p;
    return buffer[base] === 0xef && buffer[base + 1] === 0xbb && buffer[base + 2] === 0xbf;
}

// invariant: a comment written on the line of a `-` that opens a list, with something after it, is the head of
// what follows, as go-yaml moves it.
function headed(p: Scan): void {
    const comment = p.comments.at(-1);
    const opened =
        p.tokens.at(-2)?.kind === 'block-sequence-start' && p.tokens.at(-1)?.kind === 'block-entry';
    if (comment === undefined || !opened || comment.line.length === 0 || isBreak(p)) {
        return;
    }
    comment.head = comment.line;
    comment.line = [];
    if (comment.start.line === p.line - 1) {
        comment.token = markOf(p);
    }
}

// invariant: `yaml_parser_scan_to_next_token`: blanks, comments and line breaks are passed. A tab is a blank inside
// brackets and wherever no key may begin; where a key may begin, it is left for the token that cannot start with it.
function scanToNextToken(p: Scan): void {
    const scan = markOf(p);
    for (;;) {
        need(p, 1);
        if (p.column === 0 && atBom(p)) {
            skip(p);
        }
        need(p, 1);
        while (at(p) === space || (at(p) === tab && (p.flowLevel > 0 || !p.simpleKeyAllowed))) {
            skip(p);
            need(p, 1);
        }
        headed(p);
        if (at(p) === hash) {
            scanComments(p, scan);
        }
        if (!isBreak(p)) {
            return;
        }
        need(p, 2);
        skipLine(p);
        if (p.flowLevel === 0) {
            p.simpleKeyAllowed = true;
        }
    }
}

const indicators = new Map<number, (p: Scan) => void>([
    [
        code('['),
        (p) => {
            fetchFlowCollectionStart(p, 'flow-sequence-start');
        },
    ],
    [
        code('{'),
        (p) => {
            fetchFlowCollectionStart(p, 'flow-mapping-start');
        },
    ],
    [
        code(']'),
        (p) => {
            fetchFlowCollectionEnd(p, 'flow-sequence-end');
        },
    ],
    [
        code('}'),
        (p) => {
            fetchFlowCollectionEnd(p, 'flow-mapping-end');
        },
    ],
    [code(','), fetchFlowEntry],
    [
        code('*'),
        (p) => {
            fetchAnchor(p, 'alias');
        },
    ],
    [
        code('&'),
        (p) => {
            fetchAnchor(p, 'anchor');
        },
    ],
    [code('!'), fetchTag],
    [
        code("'"),
        (p) => {
            fetchFlowScalar(p, "'");
        },
    ],
    [
        code('"'),
        (p) => {
            fetchFlowScalar(p, '"');
        },
    ],
]);

// value: the characters no plain text starts with; `-`, `?` and `:` start one when no blank follows them.
const reserved = bytesOf('-?:,[]{}#&*!|>\'"%@`');

function startsPlain(p: Scan): boolean {
    const byte = at(p);
    if (!isBlankz(p) && !reserved.has(byte)) {
        return true;
    }
    if (byte === minus) {
        return !isBlank(p, 1);
    }
    return p.flowLevel === 0 && (byte === question || byte === colon) && !isBlankz(p, 1);
}

// value: whether the byte under the scan is an indicator that depends on what follows it or on the brackets, its
// token then fetched.
function conditional(p: Scan): boolean {
    const byte = at(p);
    const flow = p.flowLevel > 0;
    if (byte === minus && isBlankz(p, 1)) {
        fetchBlockEntry(p);
    } else if (byte === question && (flow || isBlankz(p, 1))) {
        fetchKey(p);
    } else if (byte === colon && (flow || isBlankz(p, 1))) {
        fetchValue(p);
    } else if ((byte === code('|') || byte === code('>')) && !flow) {
        fetchBlockScalar(p, byte === code('|'));
    } else {
        return false;
    }
    return true;
}

function fetchContent(p: Scan): void {
    const fetcher = indicators.get(at(p));
    if (fetcher !== undefined) {
        fetcher(p);
    } else if (conditional(p)) {
        return;
    } else if (startsPlain(p)) {
        fetchPlainScalar(p);
    } else {
        throw scannerError(p, markOf(p), 'found character that cannot start any token');
    }
}

// value: the mark the comment after the next token belongs to: the token before a `:` or, inside brackets, a `,`.
function commentMark(p: Scan): Mark {
    const byte = at(p);
    const follows = p.flowLevel === 0 ? byte === colon : byte === code(',');
    return (follows ? p.tokens.at(-1)?.start : undefined) ?? markOf(p);
}

// invariant: `yaml_parser_fetch_next_token`: one more token joins the queue, with the blocks that end before it.
function fetchNextToken(p: Scan): void {
    need(p, 1);
    if (!p.streamStartProduced) {
        fetchStreamStart(p);
        return;
    }
    const scan = markOf(p);
    scanToNextToken(p);
    unrollIndent(p, p.column, scan);
    need(p, 4);
    if (at(p) === 0) {
        fetchStreamEnd(p);
    } else if (p.column === 0 && at(p) === code('%')) {
        fetchDirective(p);
    } else if (p.column === 0 && atIndicator(p)) {
        fetchDocumentIndicator(p, at(p) === minus ? 'document-start' : 'document-end');
    } else {
        const mark = commentMark(p);
        fetchContent(p);
        if (p.tokens.at(-1)?.kind !== 'block-entry') {
            scanLineComment(p, mark);
        }
    }
}

// invariant: `yaml_parser_fetch_more_tokens`: the parser is handed a token only when two more stand behind it, and
// while a key that may begin at it has not met its `:` or run out.
function fetchMoreTokens(p: Scan): void {
    for (;;) {
        if (queued(p) > 2) {
            const level = p.simpleKeysByToken.get(p.tokensParsed);
            const key = level === undefined ? undefined : p.simpleKeys[level];
            if (key === undefined || !keyValid(p, key)) {
                break;
            }
        }
        fetchNextToken(p);
    }
    p.tokenAvailable = true;
}

// invariant: `yaml_parser_unfold_comments`: the comments that belong before a token join the parser's head comment;
// a head comment waits past the end of a block for the token after it.
function unfoldComments(p: Scan, token: Token): void {
    for (;;) {
        const comment = p.comments[p.commentsHead];
        if (comment === undefined || token.start.index < comment.token.index) {
            return;
        }
        if (comment.head.length > 0) {
            if (token.kind === 'block-end') {
                return;
            }
            p.headComment =
                p.headComment.length > 0
                    ? [...p.headComment, 0x0a, ...comment.head]
                    : [...comment.head];
        }
        p.comments[p.commentsHead] = commentOf({});
        p.commentsHead++;
    }
}

export function peekToken(p: Scan): Token {
    if (!p.tokenAvailable) {
        fetchMoreTokens(p);
    }
    const token = p.tokens[p.head];
    if (token === undefined) {
        throw scannerError(p, markOf(p), 'the queue holds no token');
    }
    unfoldComments(p, token);
    return token;
}

export function skipToken(p: Scan): void {
    p.tokenAvailable = false;
    p.tokensParsed++;
    p.streamEndProduced = p.tokens[p.head]?.kind === 'stream-end';
    p.head++;
}
