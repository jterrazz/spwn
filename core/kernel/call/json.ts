import type { Plain } from '../schema/schema.ts';

// value: a document already written as JSON, which `marshal` writes as it is, compacted, as Go writes a
// `json.RawMessage`.
export class Raw {
    readonly text: string;

    constructor(text: string) {
        this.text = text;
    }
}

const html = new Set(['&', '<', '>']);

function escaped(letter: string): string {
    return `\\u${(letter.codePointAt(0) ?? 0).toString(16).padStart(4, '0')}`;
}

const short = new Map([
    ['\b', String.raw`\b`],
    ['\t', String.raw`\t`],
    ['\n', String.raw`\n`],
    ['\f', String.raw`\f`],
    ['\r', String.raw`\r`],
    ['"', String.raw`\"`],
    ['\\', String.raw`\\`],
]);

const lineSeparator = String.fromCodePoint(0x20_28);
const paragraphSeparator = String.fromCodePoint(0x20_29);
const replacement = escaped(String.fromCodePoint(0xff_fd));
const kelvin = String.fromCodePoint(0x21_2a);
const longS = String.fromCodePoint(0x01_7f);

function isLone(letter: string): boolean {
    const code = letter.codePointAt(0) ?? 0;
    return letter.length === 1 && code >= 0xd8_00 && code <= 0xdf_ff;
}

function letterOf(letter: string, escapeHTML: boolean): string {
    const named = short.get(letter);
    if (named !== undefined) {
        return named;
    }
    if (
        letter < ' ' ||
        letter === lineSeparator ||
        letter === paragraphSeparator ||
        (escapeHTML && html.has(letter))
    ) {
        return escaped(letter);
    }
    return isLone(letter) ? replacement : letter;
}

// invariant: a text is quoted as Go's encoding/json quotes it: `\b`, `\f`, `\n`, `\r`, `\t` short, every other
// control letter, U+2028 and U+2029 by their number, `<`, `>` and `&` too unless HTML escaping is off, and a lone
// surrogate, which Go holds as invalid UTF-8, as U+FFFD.
export function quote(text: string, escapeHTML = true): string {
    let quoted = '"';
    for (const letter of text) {
        quoted += letterOf(letter, escapeHTML);
    }
    return `${quoted}"`;
}

function escapedInText(letter: string, escapeHTML: boolean): string {
    const escapes =
        escapeHTML &&
        (html.has(letter) || letter === lineSeparator || letter === paragraphSeparator);
    return escapes ? escaped(letter) : letter;
}

// invariant: a written document is compacted as Go compacts a `json.RawMessage`: no blank outside a text, and inside
// one `<`, `>`, `&`, U+2028 and U+2029 by their number when HTML escaping is on; every other letter as it was.
export function compact(raw: string, escapeHTML = true): string {
    let out = '';
    let inText = false;
    for (let at = 0; at < raw.length; at += 1) {
        const letter = raw.charAt(at);
        if (inText) {
            out += escapedInText(letter, escapeHTML);
            if (letter === '\\') {
                out += raw.charAt(at + 1);
                at += 1;
            } else if (letter === '"') {
                inText = false;
            }
        } else if (!' \t\n\r'.includes(letter)) {
            out += letter;
            inText = letter === '"';
        }
    }
    return out;
}

function marshalObject(value: object, escapeHTML: boolean): string {
    const written = Object.entries(value)
        .filter(([, field]) => field !== undefined)
        .map(([key, field]) => `${quote(key, escapeHTML)}:${marshal(field, escapeHTML)}`);
    return `{${written.join(',')}}`;
}

function hasToJSON(value: object): value is { toJSON: () => unknown } {
    return 'toJSON' in value && typeof value.toJSON === 'function';
}

// invariant: a value is written as Go's `json.Marshal` writes the same document: a record's keys in the order it
// holds them, nothing absent written, a text quoted as `quote` says, a number as JavaScript writes it, which is Go's
// shortest form for every finite number, and a value that writes itself by `toJSON` as what it writes.
export function marshal(value: unknown, escapeHTML = true): string {
    if (value === undefined || value === null) {
        return 'null';
    }
    if (typeof value === 'string') {
        return quote(value, escapeHTML);
    }
    if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
        return String(value);
    }
    if (value instanceof Raw) {
        return compact(value.text, escapeHTML);
    }
    if (Array.isArray(value)) {
        return `[${value.map((one: unknown) => marshal(one, escapeHTML)).join(',')}]`;
    }
    if (typeof value === 'object') {
        return hasToJSON(value)
            ? marshal(value.toJSON(), escapeHTML)
            : marshalObject(value, escapeHTML);
    }
    return 'null';
}

// value: two texts in the order of their UTF-8 bytes, which is the order of their code points: the order Go sorts the
// keys of a map in.
export function byBytes(one: string, other: string): number {
    let at = 0;
    while (at < one.length && at < other.length) {
        const left = one.codePointAt(at) ?? 0;
        const right = other.codePointAt(at) ?? 0;
        if (left !== right) {
            return left - right;
        }
        at += left > 0xff_ff ? 2 : 1;
    }
    return one.length - other.length;
}

// invariant: a document held as keys and values already written is written as Go's `json.Marshal` writes a map: its
// keys sorted by their bytes, each value compacted, never in the order JavaScript would keep an object's keys.
export function marshalMap(entries: Iterable<readonly [string, string]>): string {
    const written = [...entries]
        .toSorted(([one], [other]) => byBytes(one, other))
        .map(([key, raw]) => `${quote(key)}:${compact(raw)}`);
    return `{${written.join(',')}}`;
}

// value: a plain value as Go's `json.Marshal` writes what go-yaml decoded: a map's keys sorted by their bytes, a text
// quoted with HTML escaped, an integer whole, and a float as Go writes it; a float that is no number is an error.
export function marshalPlain(value: Plain): string {
    if (value === null || typeof value === 'boolean' || typeof value === 'bigint') {
        return String(value);
    }
    if (typeof value === 'string') {
        return quote(value);
    }
    if (typeof value === 'number') {
        if (!Number.isFinite(value)) {
            const said = Number.isNaN(value) ? 'NaN' : value > 0 ? '+Inf' : '-Inf';
            throw new Error(`json: unsupported value: ${said}`);
        }
        return Object.is(value, -0) ? '-0' : String(value);
    }
    if (value instanceof Map) {
        const keys = [...value.keys()].toSorted(byBytes);
        return `{${keys.map((key) => `${quote(key)}:${marshalPlain(value.get(key) ?? null)}`).join(',')}}`;
    }
    return `[${value.map((one) => marshalPlain(one)).join(',')}]`;
}

// value: one key of a document as it is written, and its value as it is written.
export type Written = { readonly key: string; readonly raw: string };

const blank = new Set([' ', '\t', '\n', '\r']);

function past(raw: string, from: number): number {
    let at = from;
    while (at < raw.length && blank.has(raw.charAt(at))) {
        at += 1;
    }
    return at;
}

function textEnd(raw: string, from: number): number {
    let at = from + 1;
    while (at < raw.length && raw.charAt(at) !== '"') {
        at += raw.charAt(at) === '\\' ? 2 : 1;
    }
    return at + 1;
}

function scalarEnd(raw: string, from: number): number {
    let at = from;
    while (at < raw.length && !',}] \t\n\r'.includes(raw.charAt(at))) {
        at += 1;
    }
    return at;
}

function nestedEnd(raw: string, from: number): number {
    let depth = 0;
    let at = from;
    while (at < raw.length) {
        const letter = raw.charAt(at);
        if (letter === '"') {
            at = textEnd(raw, at);
            continue;
        }
        depth += letter === '{' || letter === '[' ? 1 : 0;
        depth -= letter === '}' || letter === ']' ? 1 : 0;
        at += 1;
        if (depth === 0) {
            return at;
        }
    }
    return raw.length;
}

// value: where a value that opens at `from` ends: past its text, past its closing bracket, or before the comma, blank
// or bracket after a number or a word.
function valueEnd(raw: string, from: number): number {
    const opening = raw.charAt(from);
    if (opening === '"') {
        return textEnd(raw, from);
    }
    return opening === '{' || opening === '[' ? nestedEnd(raw, from) : scalarEnd(raw, from);
}

function parses(raw: string): unknown {
    try {
        return JSON.parse(raw) as unknown;
    } catch {
        return undefined;
    }
}

// invariant: the keys of a document are read as they are written, in their order, a key written twice read twice:
// what a guard reads of an input and what the call acts on are one value, however the keys are written. A text that
// is no JSON object has none.
export function keys(raw: string): readonly Written[] | undefined {
    const parsed = parses(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return undefined;
    }
    const read: Written[] = [];
    let at = past(raw, past(raw, 0) + 1);
    while (raw.charAt(at) === '"') {
        const end = textEnd(raw, at);
        const key: unknown = JSON.parse(raw.slice(at, end));
        at = past(raw, past(raw, end) + 1);
        const closed = valueEnd(raw, at);
        read.push({ key: typeof key === 'string' ? key : '', raw: raw.slice(at, closed) });
        at = past(raw, closed);
        if (raw.charAt(at) === ',') {
            at = past(raw, at + 1);
        }
    }
    return read;
}

// invariant: the entries of a list are read as they are written, in their order, each by the text it is written with:
// what a reader is handed of an entry is the entry's own bytes, never a value read and written again. A text that is no
// JSON list has none.
export function items(raw: string): readonly string[] | undefined {
    if (!Array.isArray(parses(raw))) {
        return undefined;
    }
    const read: string[] = [];
    let at = past(raw, past(raw, 0) + 1);
    while (at < raw.length && raw.charAt(at) !== ']') {
        const closed = valueEnd(raw, at);
        read.push(raw.slice(at, closed));
        at = past(raw, closed);
        if (raw.charAt(at) === ',') {
            at = past(raw, at + 1);
        }
    }
    return read;
}

// invariant: two keys name one input when they are equal in any case, as Go's encoding/json matches a key to a field
// by `bytes.EqualFold`: ASCII letters fold, and so do the two letters Unicode folds into ASCII, the Kelvin sign into
// `k` and the long s into `s`.
export function fold(key: string): string {
    return key
        .replaceAll(kelvin, 'k')
        .replaceAll(longS, 's')
        .replaceAll(/[A-Z]/gu, (letter) => letter.toLowerCase());
}

// value: the first key of a document that names an input a key before it already named, in any case; none when each
// input is written once.
export function twice(written: readonly Written[]): string | undefined {
    const seen = new Set<string>();
    for (const one of written) {
        const folded = fold(one.key);
        if (seen.has(folded)) {
            return one.key;
        }
        seen.add(folded);
    }
    return undefined;
}
