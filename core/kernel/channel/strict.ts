import { fold } from '../call/json.ts';

// value: one JSON value as it is written: an object keeps its keys in their order and a key written twice twice, and
// every value keeps the text it was written as.
type Value =
    | { readonly entries: readonly Entry[]; readonly kind: 'object'; readonly raw: string }
    | { readonly items: readonly Value[]; readonly kind: 'array'; readonly raw: string }
    | { readonly kind: 'scalar'; readonly raw: string };

type Entry = { readonly key: string; readonly value: Value };

const blank = new Set([' ', '\t', '\n', '\r']);

function past(raw: string, from: number): number {
    let at = from;
    while (blank.has(raw.charAt(at))) {
        at += 1;
    }
    return at;
}

function textEnd(raw: string, from: number): number {
    let at = from + 1;
    while (raw.charAt(at) !== '"') {
        at += raw.charAt(at) === '\\' ? 2 : 1;
    }
    return at + 1;
}

function scalarEnd(raw: string, from: number): number {
    if (raw.charAt(from) === '"') {
        return textEnd(raw, from);
    }
    let at = from;
    while (at < raw.length && !',}] \t\n\r'.includes(raw.charAt(at))) {
        at += 1;
    }
    return at;
}

function unquoted(quoted: string): string {
    const read: unknown = JSON.parse(quoted);
    if (typeof read !== 'string') {
        throw new TypeError(`json: ${quoted} is no text`);
    }
    return read;
}

function scanned(raw: string, from: number): { readonly end: number; readonly value: Value } {
    const opening = raw.charAt(from);
    if (opening === '{') {
        const entries: Entry[] = [];
        let at = past(raw, from + 1);
        while (raw.charAt(at) === '"') {
            const keyEnd = textEnd(raw, at);
            const key = unquoted(raw.slice(at, keyEnd));
            const inner = scanned(raw, past(raw, past(raw, keyEnd) + 1));
            entries.push({ key, value: inner.value });
            at = past(raw, inner.end);
            at = raw.charAt(at) === ',' ? past(raw, at + 1) : at;
        }
        return { end: at + 1, value: { entries, kind: 'object', raw: raw.slice(from, at + 1) } };
    }
    if (opening === '[') {
        const items: Value[] = [];
        let at = past(raw, from + 1);
        while (raw.charAt(at) !== ']') {
            const inner = scanned(raw, at);
            items.push(inner.value);
            at = past(raw, inner.end);
            at = raw.charAt(at) === ',' ? past(raw, at + 1) : at;
        }
        return { end: at + 1, value: { items, kind: 'array', raw: raw.slice(from, at + 1) } };
    }
    const end = scalarEnd(raw, from);
    return { end, value: { kind: 'scalar', raw: raw.slice(from, end) } };
}

// invariant: a document read strictly is one JSON value and nothing after it, checked whole by the runtime's parser
// before a key of it is read, so the scan above only ever walks JSON that is well written.
export function parsed(raw: string): Value {
    try {
        JSON.parse(raw);
    } catch {
        throw new Error('json: it is not one JSON document');
    }
    return scanned(raw, past(raw, 0)).value;
}

function kindOf(value: Value): string {
    if (value.kind !== 'scalar') {
        return value.kind === 'object' ? 'a document' : 'a list';
    }
    if (value.raw.startsWith('"')) {
        return 'a text';
    }
    return /^[tf]/u.test(value.raw) ? 'a yes or no' : 'a number';
}

function wrong(value: Value, at: string, wanted: string): Error {
    return new Error(`json: ${at} holds ${kindOf(value)}, not ${wanted}`);
}

function isNull(value: Value): boolean {
    return value.kind === 'scalar' && value.raw === 'null';
}

// invariant: the keys of a document are matched to the names it holds as Go matches them, the name itself first, then
// in any case; a key no name holds refuses it in the oracle's words, and one name written twice in any case refuses it
// where the oracle read the last.
export function fieldsOf(
    value: Value,
    names: readonly string[],
    at: string,
): ReadonlyMap<string, Value> {
    if (isNull(value)) {
        return new Map();
    }
    if (value.kind !== 'object') {
        throw wrong(value, at, 'a document');
    }
    const read = new Map<string, Value>();
    for (const { key, value: held } of value.entries) {
        const name = names.includes(key) ? key : names.find((one) => fold(one) === fold(key));
        if (name === undefined) {
            throw new Error(`json: unknown field ${JSON.stringify(key)}`);
        }
        if (read.has(name)) {
            throw new Error(`json: the key ${JSON.stringify(key)} writes a field written before`);
        }
        read.set(name, held);
    }
    return read;
}

export function text(value: undefined | Value, at: string): string {
    if (value === undefined || isNull(value)) {
        return '';
    }
    if (value.kind !== 'scalar' || !value.raw.startsWith('"')) {
        throw wrong(value, at, 'a text');
    }
    return unquoted(value.raw);
}

export function flag(value: undefined | Value, at: string): boolean {
    if (value === undefined || isNull(value)) {
        return false;
    }
    if (value.kind !== 'scalar' || (value.raw !== 'true' && value.raw !== 'false')) {
        throw wrong(value, at, 'a yes or no');
    }
    return value.raw === 'true';
}

// invariant: a whole number is written as one, with no fraction and no exponent, as Go reads an `int`; one past what a
// number of JavaScript holds exactly is refused, never rounded.
export function whole(value: undefined | Value, at: string, signed: boolean): number {
    if (value === undefined || isNull(value)) {
        return 0;
    }
    const pattern = signed ? /^-?(?:0|[1-9]\d*)$/u : /^(?:0|[1-9]\d*)$/u;
    const read = Number(value.raw);
    if (value.kind !== 'scalar' || !pattern.test(value.raw) || !Number.isSafeInteger(read)) {
        throw wrong(value, at, signed ? 'a whole number' : 'a whole number from 0');
    }
    return read;
}

const base64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u;

export function bytes(value: undefined | Value, at: string): Uint8Array {
    const written = text(value, at);
    if (!base64.test(written)) {
        throw new Error(`json: ${at} holds a text that is no bytes in base64`);
    }
    return new Uint8Array(Buffer.from(written, 'base64'));
}

export function kept(value: undefined | Value): string {
    return value === undefined ? '' : value.raw;
}

export function list<T>(
    value: undefined | Value,
    at: string,
    each: (item: Value, at: string) => T,
): T[] {
    if (value === undefined || isNull(value)) {
        return [];
    }
    if (value.kind !== 'array') {
        throw wrong(value, at, 'a list');
    }
    return value.items.map((item) => each(item, at));
}

export function map<T>(
    value: undefined | Value,
    at: string,
    each: (item: Value, at: string) => T,
): Map<string, T> {
    const read = new Map<string, T>();
    if (value === undefined || isNull(value)) {
        return read;
    }
    if (value.kind !== 'object') {
        throw wrong(value, at, 'a map');
    }
    for (const entry of value.entries) {
        if (read.has(entry.key)) {
            throw new Error(`json: the key ${JSON.stringify(entry.key)} is written twice`);
        }
        read.set(entry.key, each(entry.value, `${at}.${entry.key}`));
    }
    return read;
}

export type { Value };
