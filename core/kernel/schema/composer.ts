import { parse } from './events.ts';
import { eventOf } from './nodes.ts';
import type { Event, EventKind } from './nodes.ts';
import { resolve, shortTag } from './resolve.ts';
import { HaltError, origin, scanOf } from './scan.ts';
import type { Scan } from './scan.ts';

// value: one node of a document as go-yaml's `yaml.Node` holds it: its kind, its short tag, its text, its anchor,
// whether a tag is written on it, whether it is a scalar written plain and with no tag, which alone go-yaml reads as a
// time, where it begins counted
// from 1, and what it holds.
export type Yaml = {
    readonly anchor: string;
    readonly column: number;
    readonly content: Yaml[];
    readonly explicit: boolean;
    readonly kind: 'alias' | 'document' | 'mapping' | 'scalar' | 'sequence';
    readonly line: number;
    readonly plain: boolean;
    readonly tag: string;
    readonly value: string;
};

// value: go-yaml's decoder over one text: the scan, the event read ahead, the anchors met, and the words of a
// refusal that is not the scan's own.
export type Composer = {
    readonly anchors: Set<string>;
    event: Event;
    readonly p: Scan;
    said: string;
    started: boolean;
};

export function composerOf(raw: Uint8Array): Composer {
    return {
        anchors: new Set(),
        event: eventOf('none', origin),
        p: scanOf(raw),
        said: '',
        started: false,
    };
}

function failed(c: Composer, said: string): HaltError {
    c.said = said;
    return new HaltError(said);
}

function peek(c: Composer): Event {
    if (c.event.kind !== 'none') {
        return c.event;
    }
    c.event = parse(c.p);
    if (c.p.error !== 'none') {
        throw new HaltError(c.p.problem);
    }
    return c.event;
}

const named: Readonly<Record<EventKind, string>> = {
    alias: 'alias',
    'document-end': 'document end',
    'document-start': 'document start',
    'mapping-end': 'mapping end',
    'mapping-start': 'mapping start',
    none: 'none',
    scalar: 'scalar',
    'sequence-end': 'sequence end',
    'sequence-start': 'sequence start',
    'stream-end': 'stream end',
    'stream-start': 'stream start',
};

function expect(c: Composer, kind: EventKind): void {
    if (c.event.kind === 'none') {
        c.event = parse(c.p);
    }
    if (c.event.kind === 'stream-end') {
        throw failed(c, 'attempted to go past the end of stream; corrupted value?');
    }
    if (c.event.kind !== kind) {
        c.p.problem = `expected ${named[kind]} event but got ${named[c.event.kind]}`;
        throw new HaltError(c.p.problem);
    }
    c.event = { ...c.event, kind: 'none' };
}

function tagFor(event: Event, kind: Yaml['kind'], fallback: string): string {
    if (event.tag !== '' && event.tag !== '!') {
        return shortTag(event.tag);
    }
    if (fallback !== '') {
        return fallback;
    }
    return kind === 'scalar' ? resolve(event.value) : '';
}

function node(c: Composer, kind: Yaml['kind'], fallback: string): Yaml {
    const { event } = c;
    const made: Yaml = {
        anchor: kind === 'alias' ? '' : event.anchor,
        column: event.start.column + 1,
        content: [],
        explicit: event.tag !== '' && event.tag !== '!',
        kind,
        line: event.start.line + 1,
        plain: kind === 'scalar' && event.style === 'plain' && event.tag === '',
        tag: tagFor(event, kind, fallback),
        value: kind === 'alias' ? event.anchor : event.value,
    };
    if (made.anchor !== '') {
        c.anchors.add(made.anchor);
    }
    return made;
}

function alias(c: Composer): Yaml {
    const made = node(c, 'alias', '');
    if (!c.anchors.has(made.value)) {
        throw failed(c, `unknown anchor '${made.value}' referenced`);
    }
    expect(c, 'alias');
    return made;
}

function scalar(c: Composer): Yaml {
    const { style, value } = c.event;
    const merge = value === '<<' ? '!!merge' : '';
    const made = node(c, 'scalar', style === 'plain' ? merge : '!!str');
    expect(c, 'scalar');
    return made;
}

function sequence(c: Composer): Yaml {
    const made = node(c, 'sequence', '!!seq');
    expect(c, 'sequence-start');
    while (peek(c).kind !== 'sequence-end') {
        made.content.push(composed(c));
    }
    expect(c, 'sequence-end');
    return made;
}

function mapping(c: Composer): Yaml {
    const made = node(c, 'mapping', '!!map');
    expect(c, 'mapping-start');
    while (peek(c).kind !== 'mapping-end') {
        made.content.push(composed(c), composed(c));
    }
    expect(c, 'mapping-end');
    return made;
}

function document(c: Composer): Yaml {
    const made = node(c, 'document', '');
    expect(c, 'document-start');
    made.content.push(composed(c));
    peek(c);
    expect(c, 'document-end');
    return made;
}

const composers: Partial<Record<EventKind, (c: Composer) => Yaml>> = {
    alias,
    'document-start': document,
    'mapping-start': mapping,
    scalar,
    'sequence-start': sequence,
};

function composed(c: Composer): Yaml {
    const made = next(c);
    if (made === undefined) {
        throw failed(c, 'attempted to go past the end of stream; corrupted value?');
    }
    return made;
}

// value: the next node of the stream, or nothing at its end, as go-yaml's `parser.parse`.
function next(c: Composer): undefined | Yaml {
    if (!c.started) {
        expect(c, 'stream-start');
        c.started = true;
    }
    const { kind } = peek(c);
    if (kind === 'stream-end') {
        return undefined;
    }
    const compose = composers[kind];
    if (compose === undefined) {
        throw failed(c, `internal error: attempted to parse unknown event: ${named[kind]}`);
    }
    return compose(c);
}

// value: the words go-yaml ends a refused text with: `line N: ` and the problem, the line that of the context when
// one is marked, counted from 1 for the scanner's own refusals and from 0 otherwise, as go-yaml counts it.
function problem(p: Scan): string {
    const marked = p.contextLine === 0 ? p.problemLine : p.contextLine;
    const line = marked !== 0 && p.error === 'scanner' ? marked + 1 : marked;
    const where = line === 0 ? '' : `line ${String(line)}: `;
    return where + (p.problem === '' ? 'unknown problem parsing YAML content' : p.problem);
}

export type Decoded =
    | { readonly kind: 'end' }
    | { readonly kind: 'failed'; readonly message: string }
    | { readonly kind: 'node'; readonly node: Yaml };

// invariant: go-yaml's `Decoder.Decode` into a `yaml.Node`: the next document of the text, the end of the text, or
// the error go-yaml answers, word for word.
export function decode(c: Composer): Decoded {
    try {
        const made = next(c);
        return made === undefined ? { kind: 'end' } : { kind: 'node', node: made };
    } catch (error) {
        if (!(error instanceof HaltError)) {
            throw error;
        }
        const message = c.said === '' ? problem(c.p) : c.said;
        c.said = '';
        return { kind: 'failed', message: `yaml: ${message}` };
    }
}
