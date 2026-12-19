// value: a place in the text as go-yaml marks it, all three counted from 0: the character, the line, and the
// character on the line.
export type Mark = { readonly column: number; readonly index: number; readonly line: number };

export const origin: Mark = { column: 0, index: 0, line: 0 };

export type TokenKind =
    | 'alias'
    | 'anchor'
    | 'block-end'
    | 'block-entry'
    | 'block-mapping-start'
    | 'block-sequence-start'
    | 'document-end'
    | 'document-start'
    | 'flow-entry'
    | 'flow-mapping-end'
    | 'flow-mapping-start'
    | 'flow-sequence-end'
    | 'flow-sequence-start'
    | 'key'
    | 'scalar'
    | 'stream-end'
    | 'stream-start'
    | 'tag'
    | 'tag-directive'
    | 'value'
    | 'version-directive';

export type Style = 'double' | 'folded' | 'literal' | 'plain' | 'single';

export type Token = {
    readonly end: Mark;
    readonly kind: TokenKind;
    readonly major: number;
    readonly minor: number;
    readonly prefix: readonly number[];
    readonly start: Mark;
    readonly style: Style;
    readonly suffix: readonly number[];
    readonly value: readonly number[];
};

const empty: readonly number[] = [];

export function tokenOf(kind: TokenKind, start: Mark, end: Mark, more: Partial<Token> = {}): Token {
    return {
        end: more.end ?? end,
        kind: more.kind ?? kind,
        major: more.major ?? 0,
        minor: more.minor ?? 0,
        prefix: more.prefix ?? empty,
        start: more.start ?? start,
        style: more.style ?? 'plain',
        suffix: more.suffix ?? empty,
        value: more.value ?? empty,
    };
}

export type SimpleKey = {
    readonly mark: Mark;
    possible: boolean;
    readonly required: boolean;
    readonly tokenNumber: number;
};

// value: one comment as the scanner keeps it until a token takes it: where its scan began, the token it belongs
// after, where it starts and ends, and its text as a head, a line or a foot.
export type Comment = {
    end: Mark;
    foot: number[];
    head: number[];
    line: number[];
    scan: Mark;
    start: Mark;
    token: Mark;
};

export function commentOf(given: Partial<Comment>): Comment {
    return {
        end: origin,
        foot: [],
        head: [],
        line: [],
        scan: origin,
        start: origin,
        token: origin,
        ...given,
    };
}

export type State =
    | 'block-mapping-first-key'
    | 'block-mapping-key'
    | 'block-mapping-value'
    | 'block-node'
    | 'block-node-or-indentless-sequence'
    | 'block-sequence-entry'
    | 'block-sequence-first-entry'
    | 'document-content'
    | 'document-end'
    | 'document-start'
    | 'end'
    | 'flow-mapping-empty-value'
    | 'flow-mapping-first-key'
    | 'flow-mapping-key'
    | 'flow-mapping-value'
    | 'flow-node'
    | 'flow-sequence-entry'
    | 'flow-sequence-entry-mapping-end'
    | 'flow-sequence-entry-mapping-key'
    | 'flow-sequence-entry-mapping-value'
    | 'flow-sequence-first-entry'
    | 'implicit-document-start'
    | 'indentless-sequence-entry'
    | 'stream-start';

export type Directive = { readonly handle: string; readonly prefix: readonly number[] };

// value: everything go-yaml's reader, scanner and parser keep between two calls, field for field, so the port can be
// held beside `readerc.go`, `scannerc.go` and `parserc.go`.
// invariant: the buffer is never moved: `base` is where go-yaml's own buffer would begin, and every byte past what
// is decoded reads as 0, as go-yaml pads its buffer at the end of the input.
export type Scan = {
    base: number;
    readonly buffer: Uint8Array;
    column: number;
    readonly comments: Comment[];
    commentsHead: number;
    contextLine: number;
    encoding: 'any' | 'utf8' | 'utf16be' | 'utf16le';
    eof: boolean;
    error: 'none' | 'parser' | 'reader' | 'scanner';
    filled: number;
    flowLevel: number;
    head: number;
    headComment: number[];
    indent: number;
    readonly indents: number[];
    index: number;
    line: number;
    readonly marks: Mark[];
    newlines: number;
    pos: number;
    problem: string;
    problemLine: number;
    readonly raw: Uint8Array;
    rawEnd: number;
    rawPos: number;
    rawStart: number;
    simpleKeyAllowed: boolean;
    readonly simpleKeys: SimpleKey[];
    readonly simpleKeysByToken: Map<number, number>;
    state: State;
    readonly states: State[];
    streamEndProduced: boolean;
    streamStartProduced: boolean;
    readonly tagDirectives: Directive[];
    readonly tagHandles: Set<string>;
    tokenAvailable: boolean;
    readonly tokens: Token[];
    tokensParsed: number;
    unread: number;
    width: number;
};

export function scanOf(raw: Uint8Array): Scan {
    return {
        base: 0,
        buffer: new Uint8Array(Math.ceil(raw.length * 1.5) + 8),
        column: 0,
        comments: [],
        commentsHead: 0,
        contextLine: 0,
        encoding: 'any',
        eof: false,
        error: 'none',
        filled: 0,
        flowLevel: 0,
        head: 0,
        headComment: [],
        indent: 0,
        indents: [],
        index: 0,
        line: 0,
        marks: [],
        newlines: 0,
        pos: 0,
        problem: '',
        problemLine: 0,
        raw,
        rawEnd: 0,
        rawPos: 0,
        rawStart: 0,
        simpleKeyAllowed: false,
        simpleKeys: [],
        simpleKeysByToken: new Map(),
        state: 'stream-start',
        states: [],
        streamEndProduced: false,
        streamStartProduced: false,
        tagDirectives: [],
        tagHandles: new Set(),
        tokenAvailable: false,
        tokens: [],
        tokensParsed: 0,
        unread: 0,
        width: 0,
    };
}

export function markOf(p: Scan): Mark {
    return { column: p.column, index: p.index, line: p.line };
}

// value: the deepest a document nests, brackets and indentation each: go-yaml reads 10,000 of either, and the port
// stops here so that no reading rests on the depth of the call stack (`specs/port/divergences.md`, "The schema").
export const deepest = 256;

// invariant: thrown where go-yaml returns false: the problem is already written on the scan.
export class HaltError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'HaltError';
    }
}

export function scannerError(p: Scan, context: Mark, problem: string): HaltError {
    p.error = 'scanner';
    p.contextLine = context.line;
    p.problem = problem;
    p.problemLine = p.line;
    return new HaltError(problem);
}

export function parserError(p: Scan, problem: string, at: Mark, context?: Mark): HaltError {
    p.error = 'parser';
    p.contextLine = context === undefined ? p.contextLine : context.line;
    p.problem = problem;
    p.problemLine = at.line;
    return new HaltError(problem);
}
