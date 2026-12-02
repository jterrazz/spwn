import { code, lineFeed, textOf } from './characters.ts';
import {
    blockMappingKey,
    blockMappingValue,
    blockSequenceEntry,
    flowMappingKey,
    flowMappingValue,
    flowSequenceEntry,
    flowSequenceEntryMappingEnd,
    flowSequenceEntryMappingKey,
    flowSequenceEntryMappingValue,
    indentlessSequenceEntry,
} from './collections.ts';
import { emptyScalar, eventOf, parseNode, popState, takeComments } from './nodes.ts';
import type { Event } from './nodes.ts';
import { origin, parserError } from './scan.ts';
import type { Directive, Mark, Scan, State, Token, TokenKind } from './scan.ts';
import { peekToken, skipToken } from './tokens.ts';

function streamStart(p: Scan): Event {
    const token = peekToken(p);
    if (token.kind !== 'stream-start') {
        throw parserError(p, 'did not find expected <stream-start>', token.start);
    }
    p.state = 'implicit-document-start';
    skipToken(p);
    return eventOf('stream-start', token.start);
}

function appendTagDirective(p: Scan, value: Directive, duplicates: boolean, mark: Mark): void {
    if (!p.tagHandles.has(value.handle)) {
        p.tagHandles.add(value.handle);
        p.tagDirectives.push(value);
    } else if (!duplicates) {
        throw parserError(p, 'found duplicate %TAG directive', mark);
    }
}

function versioned(p: Scan, token: Token, seen: boolean): void {
    if (seen) {
        throw parserError(p, 'found duplicate %YAML directive', token.start);
    }
    if (token.major !== 1 || token.minor !== 1) {
        throw parserError(p, 'found incompatible YAML document', token.start);
    }
}

const defaults: readonly Directive[] = [
    { handle: '!', prefix: [code('!')] },
    { handle: '!!', prefix: Array.from('tag:yaml.org,2002:', code) },
];

// invariant: `yaml_parser_process_directives`: one `%YAML 1.1` at most, each handle of a `%TAG` declared once, and
// the handles `!` and `!!` declared for every document.
function processDirectives(p: Scan): void {
    let token = peekToken(p);
    let seen = false;
    while (token.kind === 'version-directive' || token.kind === 'tag-directive') {
        if (token.kind === 'version-directive') {
            versioned(p, token, seen);
            seen = true;
        } else {
            const value = { handle: textOf(token.value), prefix: token.prefix };
            appendTagDirective(p, value, false, token.start);
        }
        skipToken(p);
        token = peekToken(p);
    }
    for (const value of defaults) {
        appendTagDirective(p, value, true, token.start);
    }
}

// invariant: a head comment before a document is cut at its last empty line: what stands above is the document's,
// and what stands below stays for the first node.
function splitHead(p: Scan): void {
    const head = p.headComment;
    for (let i = head.length - 1; i > 0; i--) {
        const last = i === head.length - 1;
        if (head[i] === lineFeed && (last || head[i - 1] === lineFeed)) {
            p.headComment = head.slice(i + 1);
            return;
        }
    }
}

const explicit = new Set<TokenKind>([
    'version-directive',
    'tag-directive',
    'document-start',
    'stream-end',
]);

function pastEnds(p: Scan): Token {
    let token = peekToken(p);
    while (token.kind === 'document-end') {
        skipToken(p);
        token = peekToken(p);
    }
    return token;
}

function documentStart(p: Scan, implicit: boolean): Event {
    const token = implicit ? peekToken(p) : pastEnds(p);
    if (implicit && !explicit.has(token.kind)) {
        processDirectives(p);
        p.states.push('document-end');
        p.state = 'block-node';
        splitHead(p);
        return eventOf('document-start', token.start);
    }
    if (token.kind === 'stream-end') {
        p.state = 'end';
        skipToken(p);
        return eventOf('stream-end', token.start);
    }
    processDirectives(p);
    const marked = peekToken(p);
    if (marked.kind !== 'document-start') {
        throw parserError(p, 'did not find expected <document start>', marked.start);
    }
    p.states.push('document-end');
    p.state = 'document-content';
    skipToken(p);
    return eventOf('document-start', token.start);
}

function documentContent(p: Scan): Event {
    const token = peekToken(p);
    if (explicit.has(token.kind) || token.kind === 'document-end') {
        popState(p);
        return emptyScalar(token.start);
    }
    return parseNode(p, true, false);
}

function documentEnd(p: Scan): Event {
    const token = peekToken(p);
    if (token.kind === 'document-end') {
        skipToken(p);
    }
    p.tagDirectives.length = 0;
    p.tagHandles.clear();
    p.state = 'document-start';
    takeComments(p);
    return eventOf('document-end', token.start);
}

const steps: Readonly<Record<State, (p: Scan) => Event>> = {
    'block-mapping-first-key': (p) => blockMappingKey(p, true),
    'block-mapping-key': (p) => blockMappingKey(p, false),
    'block-mapping-value': blockMappingValue,
    'block-node': (p) => parseNode(p, true, false),
    'block-node-or-indentless-sequence': (p) => parseNode(p, true, true),
    'block-sequence-entry': (p) => blockSequenceEntry(p, false),
    'block-sequence-first-entry': (p) => blockSequenceEntry(p, true),
    'document-content': documentContent,
    'document-end': documentEnd,
    'document-start': (p) => documentStart(p, false),
    end: () => eventOf('none', origin),
    'flow-mapping-empty-value': (p) => flowMappingValue(p, true),
    'flow-mapping-first-key': (p) => flowMappingKey(p, true),
    'flow-mapping-key': (p) => flowMappingKey(p, false),
    'flow-mapping-value': (p) => flowMappingValue(p, false),
    'flow-node': (p) => parseNode(p, false, false),
    'flow-sequence-entry': (p) => flowSequenceEntry(p, false),
    'flow-sequence-entry-mapping-end': flowSequenceEntryMappingEnd,
    'flow-sequence-entry-mapping-key': flowSequenceEntryMappingKey,
    'flow-sequence-entry-mapping-value': flowSequenceEntryMappingValue,
    'flow-sequence-first-entry': (p) => flowSequenceEntry(p, true),
    'implicit-document-start': (p) => documentStart(p, true),
    'indentless-sequence-entry': indentlessSequenceEntry,
    'stream-start': streamStart,
};

// invariant: `yaml_parser_parse`: the next event, and none after the end of the stream or a refusal.
export function parse(p: Scan): Event {
    if (p.streamEndProduced || p.error !== 'none' || p.state === 'end') {
        return eventOf('none', origin);
    }
    return steps[p.state](p);
}
