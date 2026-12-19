// value: a JSON value with its keys in the order the file holds them: an object, or any other value held as its
// compact text.
export type Node =
    | { readonly fields: Map<string, Node>; readonly keys: string[] }
    | { readonly raw: string };

const end = 'unexpected end of JSON input';

function said(character: string | undefined, context: string): Error {
    return new Error(
        character === undefined
            ? end
            : `invalid character ${JSON.stringify(character).replaceAll('"', "'")} ${context}`,
    );
}

const spaces = new Set([' ', '\t', '\n', '\r']);
const number = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/u;
const literals = ['true', 'false', 'null'] as const;

// invariant: a reader of the JSON grammar alone, as Go's decoder reads it: every value is checked whole, an object keeps
// its keys in their order, a key written twice keeps its first place and its last value, and every other value is held
// as its compact text, its strings as written.
class Reader {
    #at = 0;
    readonly #text: string;

    constructor(text: string) {
        this.#text = text;
    }

    #peek(): string | undefined {
        while (spaces.has(this.#text[this.#at] ?? '')) {
            this.#at += 1;
        }
        return this.#text[this.#at];
    }

    rest(): string | undefined {
        return this.#peek();
    }

    #string(): string {
        const from = this.#at;
        this.#at += 1;
        for (;;) {
            const character = this.#text[this.#at];
            if (character === undefined) {
                throw said(undefined, '');
            }
            if (character === '"') {
                this.#at += 1;
                return this.#text.slice(from, this.#at);
            }
            if (character < ' ') {
                throw said(character, 'in string literal');
            }
            this.#at += character === '\\' ? 2 : 1;
        }
    }

    #scalar(): string {
        const character = this.#text[this.#at];
        if (character === '"') {
            return this.#string();
        }
        const word = literals.find((one) => this.#text.startsWith(one, this.#at));
        const matched = word ?? number.exec(this.#text.slice(this.#at))?.[0];
        if (matched === undefined) {
            throw said(character, 'looking for beginning of value');
        }
        this.#at += matched.length;
        return matched;
    }

    #list(): string {
        this.#at += 1;
        const items: string[] = [];
        if (this.#peek() === ']') {
            this.#at += 1;
            return '[]';
        }
        for (;;) {
            items.push(compact(this.value()));
            const next = this.#peek();
            this.#at += 1;
            if (next === ']') {
                return `[${items.join(',')}]`;
            }
            if (next !== ',') {
                throw said(next, 'after array element');
            }
        }
    }

    #object(): Node {
        this.#at += 1;
        const read: { fields: Map<string, Node>; keys: string[] } = { fields: new Map(), keys: [] };
        if (this.#peek() === '}') {
            this.#at += 1;
            return read;
        }
        for (;;) {
            const quote = this.#peek();
            if (quote !== '"') {
                throw said(quote, 'looking for beginning of object key string');
            }
            const name = String(JSON.parse(this.#string()));
            const colon = this.#peek();
            if (colon !== ':') {
                throw said(colon, 'after object key');
            }
            this.#at += 1;
            const child = this.value();
            if (!read.fields.has(name)) {
                read.keys.push(name);
            }
            read.fields.set(name, child);
            const next = this.#peek();
            this.#at += 1;
            if (next === '}') {
                return read;
            }
            if (next !== ',') {
                throw said(next, 'after object key:value pair');
            }
        }
    }

    value(): Node {
        const first = this.#peek();
        if (first === '{') {
            return this.#object();
        }
        if (first === '[') {
            return { raw: this.#list() };
        }
        if (first === undefined) {
            throw said(undefined, '');
        }
        return { raw: this.#scalar() };
    }
}

// value: a node as compact text, its keys in their order.
function compact(node: Node): string {
    if ('raw' in node) {
        return node.raw;
    }
    return `{${node.keys.map((key) => `${quoted(key)}:${compact(node.fields.get(key) ?? { raw: 'null' })}`).join(',')}}`;
}

// value: a key written as Go's encoder writes a string: the characters HTML gives a meaning to, and the two line
// separators, escaped.
export function quoted(key: string): string {
    return JSON.stringify(key)
        .replaceAll('<', String.raw`\u003c`)
        .replaceAll('>', String.raw`\u003e`)
        .replaceAll('&', String.raw`\u0026`)
        .replaceAll(String.fromCodePoint(0x20_28), String.raw`\u2028`)
        .replaceAll(String.fromCodePoint(0x20_29), String.raw`\u2029`);
}

// invariant: the text read as one value: an object at its head is read alone, as Go's decoder reads its first value;
// any other value must be the whole text.
export function parse(text: string): Node {
    const reader = new Reader(text);
    const read = reader.value();
    if (!('raw' in read)) {
        return read;
    }
    const rest = reader.rest();
    if (rest !== undefined) {
        throw said(rest, 'after top-level value');
    }
    return read;
}

// value: a compact text indented as Go's `json.Indent` indents it, every line after the first opening with `prefix`.
export function indented(raw: string, prefix: string): string {
    let depth = 0;
    return (raw.match(tokens) ?? [])
        .map((token) => {
            depth += opens.has(token) ? 1 : 0;
            depth -= closes.has(token) ? 1 : 0;
            return spaced(token, `\n${prefix}${'  '.repeat(depth)}`);
        })
        .join('');
}

// value: the pieces of a compact text: a string as written, an empty object or list, one mark, or a run of anything
// else.
const tokens = /"(?:[^"\\]|\\.)*"|\{\}|\[\]|[{}[\],:]|[^"{}[\],:]+/gu;
const opens = new Set(['{', '[']);
const closes = new Set(['}', ']']);

function spaced(token: string, line: string): string {
    if (opens.has(token) || token === ',') {
        return token + line;
    }
    if (closes.has(token)) {
        return line + token;
    }
    return token === ':' ? ': ' : token;
}
