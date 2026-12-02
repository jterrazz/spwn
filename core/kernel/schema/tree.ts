import { isAlias, isMap, isScalar, isSeq, parseAllDocuments } from 'yaml';
import type { Pair, Document as Parsed, YAMLError } from 'yaml';

import { mapping, Node, nothing, sequence, text } from './node.ts';
import type { Form, Reading } from './node.ts';
import { formOf, resolve, shortTag } from './resolve.ts';
import { joined } from './shape.ts';

// value: the most bytes a document holds: a file a person or the engine writes is a few kilobytes, and a reading
// stays linear in what it is handed up to this bound.
export const largest = 4 * 1024 * 1024;

// value: how deep a document nests, the oracle's own bound (go-yaml's `max_flow_level` and `max_indents`).
export const deepest = 10_000;

type Yaml = unknown;

class Place {
    readonly source: string;
    readonly lines: Int32Array;
    readonly starts: Int32Array;

    // invariant: a line ends at a line feed, a carriage return, or both, as the oracle counts lines, and a column
    // counts characters, never UTF-16 units; both are taken in one pass, so a place costs nothing more.
    constructor(source: string) {
        this.source = source;
        this.lines = new Int32Array(source.length + 1);
        this.starts = new Int32Array(source.length + 1);
        let line = 1;
        let column = 1;
        for (let i = 0; i <= source.length; i++) {
            this.lines[i] = line;
            this.starts[i] = column;
            const unit = source.charCodeAt(i);
            const broken = unit === 0x0a || (unit === 0x0d && source.charCodeAt(i + 1) !== 0x0a);
            column += unit >= 0xd8_00 && unit <= 0xdb_ff ? 0 : 1;
            if (broken) {
                line++;
                column = 1;
            }
        }
    }

    // value: the line and the column of an offset, the column counted in characters as the oracle counts them.
    at(offset: number): readonly [number, number] {
        const at = Math.min(Math.max(offset, 0), this.source.length);
        return [this.lines[at] ?? 1, this.starts[at] ?? 1];
    }

    // invariant: the token after an offset, and the end of a text that does not end its last line is placed on the
    // line after, as go-yaml's scanner closes the stream on a new line.
    next(offset: number): readonly [number, number] {
        const at = following(this.source, offset);
        const [line, column] = this.at(at);
        return at === this.source.length && column > 1 ? [line + 1, 1] : [line, column];
    }

    // value: where a value that writes nothing is placed by the oracle: right after the indicator before it, the
    // blanks and a comment after that indicator passed over.
    after(offset: number): number {
        let at = offset;
        while (at > 0 && ' \t'.includes(this.source[at - 1] ?? '')) {
            at--;
        }
        return ':-?'.includes(this.source[at - 1] ?? '') && at > 0 ? at : offset;
    }

    // value: where a node with properties begins, at its first anchor or tag, as the oracle places it.
    start(offset: number, props: boolean): number {
        let begins = offset;
        for (let round = 0; props && round < 2; round++) {
            let end = begins - 1;
            while (end >= 0 && ' \t\r\n'.includes(this.source[end] ?? '')) {
                end--;
            }
            let first = end;
            while (first >= 0 && !' \t\r\n,[{'.includes(this.source[first] ?? ' ')) {
                first--;
            }
            const written = this.source.slice(first + 1, end + 1);
            const marked = Math.max(written.lastIndexOf(':!'), written.lastIndexOf(':&'));
            const token = marked < 0 ? written : written.slice(marked + 1);
            if (!token.startsWith('&') && !token.startsWith('!')) {
                break;
            }
            begins = end + 1 - token.length;
        }
        return begins;
    }
}

type Scalarish = {
    readonly anchor?: string;
    readonly range?: null | readonly [number, number, number];
    readonly tag?: string;
    readonly type?: string;
    readonly value?: unknown;
};

const quoted = new Set(['BLOCK_FOLDED', 'BLOCK_LITERAL', 'QUOTE_DOUBLE', 'QUOTE_SINGLE']);

function explicit(tag: string | undefined): string {
    return tag === undefined || tag === '!' ? '' : shortTag(tag);
}

function scalarTag(node: Scalarish): string {
    const tag = explicit(node.tag);
    if (tag !== '') {
        return tag;
    }
    const written = typeof node.value === 'string' ? node.value : '';
    if (quoted.has(node.type ?? '')) {
        return '!!str';
    }
    return written === '<<' ? '!!merge' : resolve(written);
}

class Grower {
    readonly place: Place;
    readonly reading: Reading;

    constructor(place: Place, reading: Reading) {
        this.place = place;
        this.reading = reading;
    }

    located(node: Scalarish, form: Form, written = ''): Node {
        const offset = node.range?.[0] ?? 0;
        const props = (node.anchor ?? '') !== '' || (node.tag ?? '') !== '';
        const blank =
            !props && node.type === 'PLAIN' && node.value === '' && node.range?.[1] === offset;
        const [line, column] = this.place.at(
            blank ? this.place.after(offset) : this.place.start(offset, props),
        );
        return new Node(form, line, column, written);
    }

    // value: where a node begins as the oracle places it: a map written as a block where its first key begins, any
    // other node where its first property or its first character is.
    placed(yaml: Yaml, form: Form, written: string): Node {
        const first =
            isMap(yaml) && yaml.flow !== true
                ? (yaml.items[0]?.key as null | Scalarish | undefined)
                : undefined;
        if (first !== undefined && first !== null && (first.range ?? null) !== null) {
            const at = this.located(first, form, written);
            const own = this.located(yaml as Scalarish, form, written);
            return (own.line === at.line && own.column < at.column) || own.line < at.line
                ? own
                : at;
        }
        return this.located((yaml ?? {}) as Scalarish, form, written);
    }

    grown(yaml: Yaml, path: string): Node {
        if (isAlias(yaml)) {
            const n = this.located(yaml, nothing);
            this.reading.refuse(
                n,
                path,
                'strict',
                `an alias (\`*${yaml.source}\`) is not read: write the value where it is used`,
                '',
            );
            return n;
        }
        const node = (yaml ?? {}) as Scalarish;
        const written = isScalar(yaml) && typeof yaml.value === 'string' ? yaml.value : '';
        const form: Form = isMap(yaml) ? mapping : isSeq(yaml) ? sequence : formOf(scalarTag(node));
        const n = this.placed(yaml, form, isMap(yaml) || isSeq(yaml) ? '' : written);
        if ((node.anchor ?? '') !== '') {
            this.reading.refuse(
                n,
                path,
                'strict',
                `an anchor (\`&${node.anchor ?? ''}\`) is not read: write the value where it is used`,
                '',
            );
        }
        if (isSeq(yaml)) {
            yaml.items.forEach((item, i) =>
                n.items.push(this.grown(item as Yaml, `${path}[${String(i)}]`)),
            );
        }
        if (isMap(yaml)) {
            this.keyed(n, yaml.items, path);
        }
        return n;
    }

    keyed(n: Node, pairs: readonly Pair[], path: string): void {
        const first = new Map<string, Node>();
        for (const pair of pairs) {
            const key = pair.key as Yaml;
            const keyNode = (key ?? {
                range: pair.value === null ? null : (pair.value as Scalarish).range,
            }) as Scalarish;
            const value =
                key !== null && isScalar(key) && typeof key.value === 'string' ? key.value : '';
            const at = this.placed(key ?? keyNode, text, value);
            if (key !== null && !isScalar(key)) {
                this.reading.refuse(
                    at,
                    path,
                    'strict',
                    'a key is a plain word, never a list or a map',
                    '',
                );
                continue;
            }
            if (key !== null && scalarTag(keyNode) === '!!merge') {
                this.reading.refuse(
                    at,
                    path,
                    'strict',
                    'a merge key (`<<`) is not read: write the keys where they are used',
                    '',
                );
                continue;
            }
            const written = first.get(value);
            if (written !== undefined) {
                this.reading.refuse(
                    at,
                    joined(path, value),
                    'strict',
                    `\`${joined(path, value)}\` is written twice, the first time at line ${String(written.line)}`,
                    '',
                );
                continue;
            }
            first.set(value, at);
            n.keys.push(at);
            const held = pair.value as null | Scalarish;
            const placeless = held?.range === undefined || held.range === null;
            const unmarked =
                !placeless &&
                held.value === '' &&
                held.type === 'PLAIN' &&
                !this.place.source
                    .slice(keyNode.range?.[1] ?? 0, held.range?.[0] ?? 0)
                    .includes(':');
            n.items.push(
                placeless || unmarked ? this.empty(keyNode) : this.grown(held, joined(path, value)),
            );
        }
    }

    // value: a value a pair does not write, placed where the token after its key and its indicator begins.
    empty(key: Scalarish): Node {
        const { source } = this.place;
        const at = following(source, key.range?.[1] ?? 0);
        const [line, column] = this.place.next(source[at] === ':' ? at + 1 : at);
        return new Node(nothing, line, column);
    }
}

const bom = String.fromCodePoint(0xfe_ff);

const breaks = new Set([0x85, 0x20_28, 0x20_29].map((code) => String.fromCodePoint(code)));

// invariant: the bytes are UTF-8, every character one the oracle's reader allows, the size and the nesting within
// their bounds: what fails here is refused before the text is parsed, so a parse never meets a hostile byte.
function screened(raw: string | Uint8Array, reading: Reading): string | undefined {
    const size = typeof raw === 'string' ? raw.length : raw.byteLength;
    if (size > largest) {
        reading.refuse(
            null,
            '',
            'unreadable',
            `it is not read: it holds more than ${String(largest)} bytes`,
            '',
        );
        return undefined;
    }
    const decoded = typeof raw === 'string' ? raw : utf8(raw);
    if (decoded === undefined) {
        reading.refuse(null, '', 'unreadable', 'it is not YAML: it is not UTF-8', '');
        return undefined;
    }
    const source = decoded.startsWith(bom) ? decoded.slice(1) : decoded;
    if (!printable(source)) {
        reading.refuse(
            null,
            '',
            'unreadable',
            'it is not YAML: control characters are not allowed',
            '',
        );
        return undefined;
    }
    if ([...breaks].some((one) => source.includes(one))) {
        reading.refuse(
            null,
            '',
            'unreadable',
            'it is not YAML: it holds a line break of YAML 1.1 (U+0085, U+2028 or U+2029) unescaped',
            '',
        );
        return undefined;
    }
    const lexed = tabbed(source);
    if (lexed !== '') {
        reading.refuse(null, '', 'unreadable', `it is not YAML: ${lexed}`, '');
        return undefined;
    }
    if (nested(source) > deepest) {
        reading.refuse(
            null,
            '',
            'unreadable',
            `it is not YAML: exceeded max depth of ${String(deepest)}`,
            '',
        );
        return undefined;
    }
    return source;
}

const strict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function utf8(raw: Uint8Array): string | undefined {
    try {
        return strict.decode(raw);
    } catch {
        return undefined;
    }
}

// invariant: a character is allowed as go-yaml's reader allows it: a tab, a line feed, a carriage return, printable
// ASCII, the next line, and the planes but the surrogates, `U+FFFE` and `U+FFFF`.
function printable(source: string): boolean {
    for (const character of source) {
        const value = character.codePointAt(0) ?? 0;
        const allowed =
            value === 0x09 ||
            value === 0x0a ||
            value === 0x0d ||
            (value >= 0x20 && value <= 0x7e) ||
            value === 0x85 ||
            (value >= 0xa0 && value <= 0xd7_ff) ||
            (value >= 0xe0_00 && value <= 0xff_fd) ||
            (value >= 0x1_00_00 && value <= 0x10_ff_ff);
        if (!allowed) {
            return false;
        }
    }
    return true;
}

function blankBefore(source: string, at: number): number {
    let back = at;
    while (back > 0 && ' \t'.includes(source[back - 1] ?? '')) {
        back--;
    }
    return back;
}

// value: whether a tab outside brackets stands where go-yaml's scanner reads a token: at the start of a line, or
// after an indicator `-`, `?` or `:`, before a word that is no comment; go-yaml refuses it there, and the parser
// does not.
// value: where a quoted text that opens at an offset closes, its escapes and doubled quotes passed over; the end of
// the text when it never closes.
function closing(source: string, open: number): number {
    const quote = source[open];
    for (let i = open + 1; i < source.length; i++) {
        if (quote === '"' && source[i] === '\\') {
            i++;
        } else if (source[i] === quote && quote === "'" && source[i + 1] === "'") {
            i++;
        } else if (source[i] === quote) {
            return i;
        }
    }
    return source.length;
}

// value: whether a quote opens a quoted text: written where a token begins, at the start of a line or after an
// indicator or a bracket.
function opensQuote(source: string, at: number): boolean {
    const before = source[blankBefore(source, at) - 1] ?? '\n';
    return '\n\r:-?[{,'.includes(before);
}

function tabbed(source: string): string {
    let depth = 0;
    for (let i = 0; i < source.length; i++) {
        const character = source[i] ?? '';
        if ((character === '"' || character === "'") && opensQuote(source, i)) {
            const end = closing(source, i);
            if (depth === 0 && /[\n\r]/u.test(source.slice(i, end))) {
                return 'a quoted text that spans lines outside brackets is read otherwise by go-yaml';
            }
            i = end;
        } else if (character === '#' && ' \t\n\r'.includes(source[i - 1] ?? '\n')) {
            const end = source.indexOf('\n', i);
            i = end === -1 ? source.length : end;
        } else if ('[{'.includes(character)) {
            depth++;
        } else if (']}'.includes(character)) {
            depth = Math.max(depth - 1, 0);
        } else if (character === '\t' && depth === 0 && tokenAt(source, i)) {
            return 'found character that cannot start any token';
        }
    }
    return '';
}

function tokenAt(source: string, tab: number): boolean {
    let after = tab;
    while (' \t'.includes(source[after] ?? '\n') && after < source.length) {
        after++;
    }
    if ('\n\r#'.includes(source[after] ?? '\n') || after >= source.length) {
        return false;
    }
    const back = blankBefore(source, tab);
    const before = source[back - 1] ?? '\n';
    if (before === '\n' || before === '\r') {
        return true;
    }
    return (before === '-' || before === '?') && '\n\r \t'.includes(source[back - 2] ?? '\n');
}

// value: the deepest a text could nest by its brackets, each opening counted wherever it is written: a bound that
// errs high, never low.
function nested(source: string): number {
    let depth = 0;
    let most = 0;
    for (let i = 0; i < source.length; i++) {
        const unit = source[i];
        depth += unit === '[' || unit === '{' ? 1 : unit === ']' || unit === '}' ? -1 : 0;
        depth = Math.max(depth, 0);
        most = Math.max(most, depth);
    }
    return most;
}

// value: what go-yaml reads otherwise than the parser in a plain word inside brackets: a `?` that opens it, which
// go-yaml takes for the mark of a key, and a `:` right after it and before `,`, `]` or `}`, which go-yaml keeps in
// the word. The port refuses both (`specs/port/divergences.md`, "The schema").
function bracketed(source: string, range: readonly [number, number, number]): string {
    const opens = source[range[0]] === '?';
    const closes = source[range[1]] === ':' && ',]}'.includes(source[range[1] + 1] ?? '');
    return opens || closes
        ? 'a word inside brackets that opens with `?` or ends with `:` is read otherwise by go-yaml'
        : '';
}

// value: the scalars written between double quotes, each refused for an escape go-yaml does not know (`\/`) or a code
// that is no character (a surrogate, or past `U+10FFFF`), as the oracle refuses them; and the plain words inside
// brackets go-yaml reads otherwise.
function escapes(source: string, parsed: Parsed): readonly [number, string] {
    let said: readonly [number, string] = [0, ''];
    const visit = (yaml: Yaml, flow: boolean): void => {
        if (said[1] !== '' || yaml === null) {
            return;
        }
        const named = isAlias(yaml) ? yaml.source : ((yaml as Scalarish).anchor ?? '');
        if (named !== '' && !/^[\w-]+$/u.test(named)) {
            said = [
                lineOf(source, (yaml as Scalarish).range?.[0] ?? 0),
                'an anchor named by more than letters, digits, `-` and `_` is read otherwise by go-yaml',
            ];
            return;
        }
        if (isScalar(yaml) && yaml.range !== undefined && yaml.range !== null) {
            const { range } = yaml;
            const written = source.slice(range[0], range[1]);
            const quoted = yaml.type === 'QUOTE_DOUBLE' || yaml.type === 'QUOTE_SINGLE';
            const spans = quoted && !flow && /[\n\r]/u.test(written);
            const found = spans
                ? 'a quoted text that spans lines outside brackets is read otherwise by go-yaml'
                : yaml.type === 'QUOTE_DOUBLE'
                  ? escaped(written)
                  : flow && yaml.type === 'PLAIN'
                    ? bracketed(source, range)
                    : '';
            said = found === '' ? said : [lineOf(source, range[0]), found];
        }
        if (isSeq(yaml)) {
            yaml.items.forEach((item) => visit(item as Yaml, flow || yaml.flow === true));
        }
        if (isMap(yaml)) {
            yaml.items.forEach((pair) => {
                const key = pair.key as null | Scalarish;
                const end = key?.range?.[1] ?? -1;
                const colon = end < 0 ? -1 : source.indexOf(':', end);
                if (
                    yaml.flow === true &&
                    colon >= 0 &&
                    /[\n\r]/u.test(source.slice(end, colon)) &&
                    said[1] === ''
                ) {
                    said = [lineOf(source, end), "did not find expected ',' or '}'"];
                }
                visit(pair.key as Yaml, flow || yaml.flow === true);
                visit(pair.value as Yaml, flow || yaml.flow === true);
            });
        }
    };
    visit(parsed.contents as Yaml, false);
    return said;
}

function escaped(written: string): string {
    for (let i = 0; i < written.length; i++) {
        if (written[i] !== '\\') {
            continue;
        }
        const next = written[i + 1] ?? '';
        if (next === '/') {
            return 'found unknown escape character';
        }
        const width = next === 'u' ? 4 : next === 'U' ? 8 : 0;
        const code = width === 0 ? -1 : Number.parseInt(written.slice(i + 2, i + 2 + width), 16);
        if ((code >= 0xd8_00 && code <= 0xdf_ff) || code > 0x10_ff_ff) {
            return 'found invalid Unicode character escape code';
        }
        i++;
    }
    return '';
}

// value: where the next token after an offset begins, blanks and comments passed: the oracle places a document that
// holds nothing where the token after it begins.
function following(source: string, offset: number): number {
    let at = offset;
    while (at < source.length) {
        const character = source[at] ?? '';
        if (character === '#') {
            const end = source.indexOf('\n', at);
            at = end === -1 ? source.length : end;
        } else if (' \t\r\n'.includes(character)) {
            at++;
        } else {
            break;
        }
    }
    return at;
}

function lineOf(source: string, offset: number): number {
    let line = 1;
    for (let i = 0; i < offset && i < source.length; i++) {
        line += source[i] === '\n' ? 1 : 0;
    }
    return line;
}

// value: the words of a parse that failed: go-yaml's own where a test of the oracle pins them, and the parser's
// otherwise (a row of `specs/port/divergences.md`), with the line of the oracle where it is known.
function failed(source: string, error: YAMLError): readonly [number, string] {
    const offset = error.pos[0];
    const line = lineOf(source, offset);
    const flow = /^Flow (sequence|mapping)/u.exec(error.message)?.[1];
    if ((error.code === 'MISSING_CHAR' || error.code === 'BAD_INDENT') && flow !== undefined) {
        const opening = flow === 'sequence' ? '[' : '{';
        const closing = flow === 'sequence' ? ']' : '}';
        const opened = lineOf(source, source.lastIndexOf(opening, offset));
        return [Math.max(1, opened - 1), `did not find expected ',' or '${closing}'`];
    }
    if (error.message.startsWith('Comments must be separated')) {
        return [line, 'a `#` that follows a word with no blank is read otherwise by go-yaml'];
    }
    if (error.code === 'BAD_DQ_ESCAPE') {
        const escape = source.lastIndexOf('\\', offset);
        const said = escaped(source.slice(escape, escape + 10));
        return [line, said === '' ? 'found unknown escape character' : said];
    }
    return [line, error.message.split('\n')[0] ?? error.message];
}

// invariant: a document is read strictly: one document a file, no anchor, no alias, no merge key, no key written
// twice, every key a plain word. What is refused here is refused before any schema reads the tree.
export function tree(raw: string | Uint8Array, reading: Reading): Node | null {
    const source = screened(raw, reading);
    if (source === undefined) {
        return null;
    }
    const parsed = parseAllDocuments(source.replaceAll(/\r(?!\n)/gu, '\n'), {
        merge: false,
        prettyErrors: false,
        schema: 'failsafe',
        strict: true,
        uniqueKeys: false,
        version: '1.2',
    });
    const documents = Array.isArray(parsed) ? parsed : [];
    const [first, second] = documents;
    if (first === undefined) {
        reading.refuse(null, '', 'unreadable', 'it is empty', '');
        return null;
    }
    const [error] = first.errors;
    const escape = error === undefined ? escapes(source, first) : ([0, ''] as const);
    const version =
        first.directives?.yaml.explicit === true ? first.directives.yaml.version : '1.1';
    if (error !== undefined || escape[1] !== '' || version !== '1.1') {
        const [line, says] =
            error === undefined
                ? escape[1] !== ''
                    ? escape
                    : [1, 'found incompatible YAML document']
                : failed(source, error);
        reading.refuse(new Node(nothing, line, 1), '', 'unreadable', `it is not YAML: ${says}`, '');
        return null;
    }
    const place = new Place(source);
    if (second !== undefined) {
        const marked = second.errors.length === 0 && source.startsWith('---', second.range[0]);
        const [line, column] = marked ? place.at(second.range[0]) : [1, 1];
        reading.refuse(
            new Node(nothing, line, column),
            '',
            'strict',
            'it holds a second document: a file is one document',
            '',
        );
    }
    const root = new Grower(place, reading).grown(first.contents, '');
    const contents = first.contents as null | Scalarish;
    if (
        isScalar(contents) &&
        contents.value === '' &&
        contents.type === 'PLAIN' &&
        root.text === ''
    ) {
        [root.line, root.column] = place.next(contents.range?.[0] ?? 0);
    }
    return root;
}
