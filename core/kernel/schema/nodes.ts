import { textOf } from './characters.ts';
import { origin, parserError } from './scan.ts';
import type { Mark, Scan, State, Style, Token, TokenKind } from './scan.ts';
import { peekToken, skipToken } from './tokens.ts';

export type EventKind =
    | 'alias'
    | 'document-end'
    | 'document-start'
    | 'mapping-end'
    | 'mapping-start'
    | 'none'
    | 'scalar'
    | 'sequence-end'
    | 'sequence-start'
    | 'stream-end'
    | 'stream-start';

// value: what the parser hands for one step of a document: what begins or ends, where, and for a node its anchor,
// its tag and its text.
export type Event = {
    readonly anchor: string;
    readonly kind: EventKind;
    readonly start: Mark;
    readonly style: Style;
    readonly tag: string;
    readonly value: string;
};

export function eventOf(kind: EventKind, start: Mark, more: Partial<Event> = {}): Event {
    return { anchor: '', kind, start, style: 'plain', tag: '', value: '', ...more };
}

export function popState(p: Scan): void {
    p.state = p.states.pop() ?? 'end';
}

// invariant: `yaml_parser_set_event_comments`: the comments gathered so far leave with the event.
export function takeComments(p: Scan): void {
    p.headComment = [];
}

export function emptyScalar(mark: Mark): Event {
    return eventOf('scalar', mark);
}

type Properties = {
    anchor: readonly number[];
    handle: readonly number[];
    start: Mark;
    suffix: readonly number[];
    tagged: boolean;
    tagMark: Mark;
};

function tagged(p: Scan, found: Properties, token: Token): void {
    found.tagged = true;
    found.handle = token.value;
    found.suffix = token.suffix;
    found.tagMark = token.start;
    skipToken(p);
    peekToken(p);
}

function anchored(p: Scan, found: Properties, token: Token): void {
    found.anchor = token.value;
    skipToken(p);
    peekToken(p);
}

// value: the anchor and the tag written before a node, in either order.
function properties(p: Scan): Properties {
    const token = peekToken(p);
    const found: Properties = {
        anchor: [],
        handle: [],
        start: token.start,
        suffix: [],
        tagged: false,
        tagMark: origin,
    };
    if (token.kind === 'anchor') {
        anchored(p, found, token);
        const next = peekToken(p);
        if (next.kind === 'tag') {
            tagged(p, found, next);
        }
    } else if (token.kind === 'tag') {
        tagged(p, found, token);
        const next = peekToken(p);
        if (next.kind === 'anchor') {
            anchored(p, found, next);
        }
    }
    return found;
}

// value: the tag a node is written with, its handle replaced by what a directive declares for it.
function tagOf(p: Scan, found: Properties): string {
    if (!found.tagged) {
        return '';
    }
    if (found.handle.length === 0) {
        return textOf(found.suffix);
    }
    const handle = textOf(found.handle);
    const directive = p.tagDirectives.find((one) => one.handle === handle);
    const tag = directive === undefined ? [] : [...directive.prefix, ...found.suffix];
    if (tag.length === 0) {
        throw parserError(p, 'found undefined tag handle', found.tagMark, found.start);
    }
    return textOf(tag);
}

const collections = new Map<TokenKind, readonly [State, EventKind, boolean, boolean]>([
    ['flow-sequence-start', ['flow-sequence-first-entry', 'sequence-start', false, true]],
    ['flow-mapping-start', ['flow-mapping-first-key', 'mapping-start', false, true]],
    ['block-sequence-start', ['block-sequence-first-entry', 'sequence-start', true, false]],
    ['block-mapping-start', ['block-mapping-first-key', 'mapping-start', true, false]],
]);

function collection(
    p: Scan,
    token: Token,
    block: boolean,
    more: Partial<Event>,
): Event | undefined {
    const [state, kind, blockOnly, commented] = collections.get(token.kind) ?? [];
    if (state === undefined || kind === undefined || (blockOnly === true && !block)) {
        return undefined;
    }
    p.state = state;
    if (commented === true) {
        takeComments(p);
    }
    return eventOf(kind, more.start ?? token.start, more);
}

function scalar(p: Scan, token: Token, more?: Partial<Event>): Event {
    popState(p);
    takeComments(p);
    skipToken(p);
    return {
        anchor: more?.anchor ?? '',
        kind: 'scalar',
        start: more?.start ?? token.start,
        style: token.style,
        tag: more?.tag ?? '',
        value: textOf(token.value),
    };
}

// invariant: `yaml_parser_parse_node`: an alias, or the properties of a node and then its content: a list written
// with `-` at its parent's indentation, a text, a collection in brackets or indented; properties with no content
// are a node that holds nothing; anything else is refused.
export function parseNode(p: Scan, block: boolean, indentless: boolean): Event {
    const first = peekToken(p);
    if (first.kind === 'scalar') {
        return scalar(p, first);
    }
    if (first.kind === 'alias') {
        popState(p);
        takeComments(p);
        skipToken(p);
        return eventOf('alias', first.start, { anchor: textOf(first.value) });
    }
    const found = properties(p);
    const more = { anchor: textOf(found.anchor), start: found.start, tag: tagOf(p, found) };
    const token = peekToken(p);
    if (indentless && token.kind === 'block-entry') {
        p.state = 'indentless-sequence-entry';
        return eventOf('sequence-start', found.start, more);
    }
    if (token.kind === 'scalar') {
        return scalar(p, token, more);
    }
    const opened = collection(p, token, block, more);
    if (opened !== undefined) {
        return opened;
    }
    if (more.anchor !== '' || more.tag !== '') {
        popState(p);
        return eventOf('scalar', found.start, more);
    }
    throw parserError(p, 'did not find expected node content', token.start, found.start);
}
