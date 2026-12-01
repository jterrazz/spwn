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

function isLone(text: string, at: number): boolean {
    const code = text.charCodeAt(at);
    if (code >= 0xd8_00 && code <= 0xdb_ff) {
        const next = text.charCodeAt(at + 1);
        return !(next >= 0xdc_00 && next <= 0xdf_ff);
    }
    if (code >= 0xdc_00 && code <= 0xdf_ff) {
        const before = text.charCodeAt(at - 1);
        return !(before >= 0xd8_00 && before <= 0xdb_ff);
    }
    return false;
}

function letterOf(text: string, at: number, escapeHTML: boolean): string {
    const letter = text.charAt(at);
    const named = short.get(letter);
    if (named !== undefined) {
        return named;
    }
    if (letter < ' ' || letter === ' ' || letter === ' ' || (escapeHTML && html.has(letter))) {
        return escaped(letter);
    }
    return isLone(text, at) ? String.raw`�` : letter;
}

// invariant: a text is quoted as Go's encoding/json quotes it: `\b`, `\f`, `\n`, `\r`, `\t` short, every other
// control letter, U+2028 and U+2029 by their number, `<`, `>` and `&` too unless HTML escaping is off, and a lone
// surrogate, which Go holds as invalid UTF-8, as U+FFFD.
export function quote(text: string, escapeHTML = true): string {
    let quoted = '"';
    for (let at = 0; at < text.length; at += 1) {
        quoted += letterOf(text, at, escapeHTML);
    }
    return `${quoted}"`;
}

// invariant: a written document is compacted as Go compacts a `json.RawMessage`: no blank outside a text, and inside
// one `<`, `>`, `&`, U+2028 and U+2029 by their number when HTML escaping is on; every other letter as it was.
export function compact(raw: string, escapeHTML = true): string {
    let out = '';
    let inText = false;
    for (let at = 0; at < raw.length; at += 1) {
        const letter = raw.charAt(at);
        if (inText) {
            const escapes = escapeHTML && (html.has(letter) || letter === ' ' || letter === ' ');
            out += escapes ? escaped(letter) : letter;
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
        return hasToJSON(value) ? marshal(value.toJSON(), escapeHTML) : marshalObject(value, escapeHTML);
    }
    return 'null';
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

function valueEnd(raw: string, from: number): number {
    let depth = 0;
    for (let at = from; at < raw.length; ) {
        const letter = raw.charAt(at);
        if (letter === '"') {
            at = textEnd(raw, at);
            if (depth === 0) {
                return at;
            }
            continue;
        }
        if (letter === '{' || letter === '[') {
            depth += 1;
        } else if (letter === '}' || letter === ']') {
            if (depth === 0) {
                return at;
            }
            depth -= 1;
            if (depth === 0) {
                return at + 1;
            }
        } else if (depth === 0 && (letter === ',' || blank.has(letter))) {
            return at;
        }
        at += 1;
    }
    return raw.length;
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

// invariant: two keys name one input when they are equal in any case, as Go's encoding/json matches a key to a field
// by `bytes.EqualFold`: ASCII letters fold, and so do the two letters Unicode folds into ASCII, the Kelvin sign into
// `k` and the long s into `s`.
export function fold(key: string): string {
    return key.replaceAll('K', 'k').replaceAll('ſ', 's').replaceAll(/[A-Z]/gu, (letter) => letter.toLowerCase());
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
