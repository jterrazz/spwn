import { emptyScalar, eventOf, parseNode, popState, takeComments } from './nodes.ts';
import type { Event } from './nodes.ts';
import { HaltError, origin, parserError } from './scan.ts';
import type { Scan, State, Token, TokenKind } from './scan.ts';
import { peekToken, skipToken } from './tokens.ts';

function open(p: Scan, first: boolean): void {
    if (first) {
        p.marks.push(peekToken(p).start);
        skipToken(p);
    }
}

function among(token: Token, ...kinds: readonly TokenKind[]): boolean {
    return kinds.includes(token.kind);
}

// value: the node that follows, the parser coming back to a state after it.
function nodeThen(p: Scan, state: State, block: boolean, indentless = false): Event {
    p.states.push(state);
    return parseNode(p, block, indentless);
}

// invariant: `yaml_parser_split_stem_comment`: a head comment before a `-` that opens a nested block belongs to
// the block. A token that cannot be read is no refusal here: go-yaml reads on, and so does the port.
function splitStem(p: Scan, stem: number): void {
    if (stem === 0) {
        return;
    }
    let token: Token | undefined = undefined;
    try {
        token = peekToken(p);
    } catch (error) {
        if (!(error instanceof HaltError)) {
            throw error;
        }
    }
    if (token === undefined || !among(token, 'block-sequence-start', 'block-mapping-start')) {
        return;
    }
    p.headComment = p.headComment.slice(stem + 1);
}

function entry(p: Scan, state: State, ends: readonly TokenKind[]): Event {
    const mark = peekToken(p).end;
    const stem = p.headComment.length;
    skipToken(p);
    splitStem(p, stem);
    if (!among(peekToken(p), ...ends)) {
        return nodeThen(p, state, true);
    }
    p.state = state;
    return emptyScalar(mark);
}

export function blockSequenceEntry(p: Scan, first: boolean): Event {
    open(p, first);
    const token = peekToken(p);
    if (token.kind === 'block-entry') {
        return entry(p, 'block-sequence-entry', ['block-entry', 'block-end']);
    }
    const context = p.marks.pop() ?? origin;
    if (token.kind !== 'block-end') {
        throw parserError(p, "did not find expected '-' indicator", token.start, context);
    }
    popState(p);
    skipToken(p);
    return eventOf('sequence-end', token.start);
}

export function indentlessSequenceEntry(p: Scan): Event {
    const token = peekToken(p);
    if (token.kind === 'block-entry') {
        return entry(p, 'indentless-sequence-entry', ['block-entry', 'key', 'value', 'block-end']);
    }
    popState(p);
    return eventOf('sequence-end', token.start);
}

const afterKey = ['key', 'value', 'block-end'] as const;

export function blockMappingKey(p: Scan, first: boolean): Event {
    open(p, first);
    const token = peekToken(p);
    if (token.kind === 'key') {
        skipToken(p);
        if (!among(peekToken(p), ...afterKey)) {
            return nodeThen(p, 'block-mapping-value', true, true);
        }
        p.state = 'block-mapping-value';
        return emptyScalar(token.end);
    }
    const context = p.marks.pop() ?? origin;
    if (token.kind !== 'block-end') {
        throw parserError(p, 'did not find expected key', token.start, context);
    }
    popState(p);
    takeComments(p);
    skipToken(p);
    return eventOf('mapping-end', token.start);
}

export function blockMappingValue(p: Scan): Event {
    const token = peekToken(p);
    if (token.kind !== 'value') {
        p.state = 'block-mapping-key';
        return emptyScalar(token.start);
    }
    skipToken(p);
    if (!among(peekToken(p), ...afterKey)) {
        return nodeThen(p, 'block-mapping-key', true, true);
    }
    p.state = 'block-mapping-key';
    return emptyScalar(token.end);
}

// value: the token an entry inside brackets begins with: after the first entry a `,` stands before it, or the
// brackets are refused in go-yaml's words.
function flowEntry(p: Scan, first: boolean, closer: TokenKind): Token {
    const token = peekToken(p);
    if (first || token.kind === closer) {
        return token;
    }
    if (token.kind !== 'flow-entry') {
        const context = p.marks.pop() ?? origin;
        const wanted = closer === 'flow-sequence-end' ? ']' : '}';
        throw parserError(p, `did not find expected ',' or '${wanted}'`, token.start, context);
    }
    skipToken(p);
    return peekToken(p);
}

function close(p: Scan, token: Token, kind: 'mapping-end' | 'sequence-end'): Event {
    popState(p);
    p.marks.pop();
    takeComments(p);
    skipToken(p);
    return eventOf(kind, token.start);
}

export function flowSequenceEntry(p: Scan, first: boolean): Event {
    open(p, first);
    const token = flowEntry(p, first, 'flow-sequence-end');
    if (token.kind === 'key') {
        p.state = 'flow-sequence-entry-mapping-key';
        skipToken(p);
        return eventOf('mapping-start', token.start);
    }
    if (token.kind !== 'flow-sequence-end') {
        return nodeThen(p, 'flow-sequence-entry', false);
    }
    return close(p, token, 'sequence-end');
}

export function flowSequenceEntryMappingKey(p: Scan): Event {
    const token = peekToken(p);
    if (!among(token, 'value', 'flow-entry', 'flow-sequence-end')) {
        return nodeThen(p, 'flow-sequence-entry-mapping-value', false);
    }
    skipToken(p);
    p.state = 'flow-sequence-entry-mapping-value';
    return emptyScalar(token.end);
}

export function flowSequenceEntryMappingValue(p: Scan): Event {
    const token = peekToken(p);
    if (token.kind === 'value') {
        skipToken(p);
        if (!among(peekToken(p), 'flow-entry', 'flow-sequence-end')) {
            return nodeThen(p, 'flow-sequence-entry-mapping-end', false);
        }
    }
    p.state = 'flow-sequence-entry-mapping-end';
    return emptyScalar(token.start);
}

export function flowSequenceEntryMappingEnd(p: Scan): Event {
    const token = peekToken(p);
    p.state = 'flow-sequence-entry';
    return eventOf('mapping-end', token.start);
}

export function flowMappingKey(p: Scan, first: boolean): Event {
    open(p, first);
    const token = flowEntry(p, first, 'flow-mapping-end');
    if (token.kind === 'key') {
        skipToken(p);
        const next = peekToken(p);
        if (!among(next, 'value', 'flow-entry', 'flow-mapping-end')) {
            return nodeThen(p, 'flow-mapping-value', false);
        }
        p.state = 'flow-mapping-value';
        return emptyScalar(next.start);
    }
    if (token.kind !== 'flow-mapping-end') {
        return nodeThen(p, 'flow-mapping-empty-value', false);
    }
    return close(p, token, 'mapping-end');
}

export function flowMappingValue(p: Scan, empty: boolean): Event {
    let token = peekToken(p);
    if (!empty && token.kind === 'value') {
        skipToken(p);
        token = peekToken(p);
        if (!among(token, 'flow-entry', 'flow-mapping-end')) {
            return nodeThen(p, 'flow-mapping-key', false);
        }
    }
    p.state = 'flow-mapping-key';
    return emptyScalar(token.start);
}
