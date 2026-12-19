import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Document as Page } from '../../../../kernel/page/page.ts';

const kernelPage = fileURLToPath(new URL('../../../../kernel/page', import.meta.url));

// value: every closed list of a document, by the union it is in the kernel, with each kind of it by the name of its
// type: what a value of that list is read as, by the word it says under `kind`.
const closed: Readonly<Record<string, readonly string[]>> = {
    Block: [
        'Notice',
        'Tiles',
        'Briefs',
        'Table',
        'Cards',
        'Code',
        'Holds',
        'Words',
        'Browser',
        'Facts',
        'Split',
        'Steps',
        'Form',
        'Shares',
        'List',
    ],
    Button: ['Ask', 'Open'],
    Cell: ['Pressed', 'Amount', 'Meter', 'Spark', 'Instant', 'Badge', 'Duration', 'Named', 'Text'],
    Control: ['Choice', 'Switch'],
    Part: ['Chip', 'Word'],
    Preview: ['Rest', 'Screen', 'Trend', 'Swatches', 'Glyphs', 'Sketch'],
    Reading: ['Measured', 'Said'],
};

// invariant: each value of every closed list the kit reads, by the name of its type, so a proof holds the list whole.
export function kinds(): readonly string[] {
    return Object.values(closed).flat().toSorted();
}

// value: one field of a type of the kernel's page, by its key and the type it holds as its declaration writes it.
type Field = { readonly key: string; readonly type: string };

// value: what the kernel's page declares, read from its source as Go's reflection read its types: the fields of each
// type of fields, the word each kind says under `kind`, and the types that are a list of words, each held as text.
type Declared = {
    readonly fields: ReadonlyMap<string, readonly Field[]>;
    readonly texts: ReadonlySet<string>;
    readonly words: ReadonlyMap<string, string>;
};

function fieldsOf(body: string): readonly Field[] {
    return body
        .split(';')
        .map((line) => /readonly (?<key>\w+)\??: (?<type>[^;]+)/u.exec(line.trim())?.groups)
        .flatMap((one) =>
            one === undefined ? [] : [{ key: one.key ?? '', type: one.type?.trim() ?? '' }],
        );
}

function declaredOf(): Declared {
    const sources = readdirSync(kernelPage)
        .filter((name) => name.endsWith('.ts'))
        .map((name) => readFileSync(join(kernelPage, name), 'utf8'))
        .join('\n');
    const types = [...sources.matchAll(/export type (?<name>\w+) = \{(?<body>[^}]*)\};/gu)];
    const fields = new Map(
        types.map((one) => [one.groups?.name ?? '', fieldsOf(one.groups?.body ?? '')]),
    );
    const words = new Map(
        types.flatMap((one) => {
            const word = /readonly kind: '(?<word>[^']+)'/u.exec(one.groups?.body ?? '')?.groups
                ?.word;
            return word === undefined ? [] : [[one.groups?.name ?? '', word] as const];
        }),
    );
    const texts = new Set(
        [...sources.matchAll(/export type (?<name>\w+) = '[^']*'(?: \| '[^']*')*;/gu)].map(
            (one) => one.groups?.name ?? '',
        ),
    );
    return { fields, texts, words };
}

const declared = declaredOf();

// value: a value of the JSON a document is written in, read as the object it is, or none.
function objectOf(raw: unknown): Readonly<Record<string, unknown>> | undefined {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        return undefined;
    }
    return Object.fromEntries(Object.entries(raw));
}

// value: the type a field holds, with what only says it may be absent taken off.
function held(type: string): string {
    return type
        .split('|')
        .map((one) => one.trim())
        .filter((one) => one !== 'undefined' && one !== 'null')
        .join(' | ');
}

// value: the type each item of a list holds, or none for a type that is no list.
function itemOf(type: string): string | undefined {
    const listed = /^(?:readonly )?\(?(?<item>.+?)\)?\[\]$/u.exec(type)?.groups?.item;
    return listed?.replace(/^\(/u, '').replace(/\)$/u, '');
}

function unionOf(type: string): string | undefined {
    return Object.keys(closed).find((name) => name === type);
}

// value: what JavaScript calls the value a leaf holds, by the type it is declared: a text, a word of a list included, a
// number, or a yes or no; none for a type that is no leaf.
function leafOf(type: string): 'boolean' | 'number' | 'string' | undefined {
    if (type === 'number' || type === 'boolean') {
        return type;
    }
    return type === 'string' || /^'[^']*'$/u.test(type) || declared.texts.has(type)
        ? 'string'
        : undefined;
}

// value: the kind of a value of the JSON a document is written in, in the words a refusal says it.
function writtenAs(raw: unknown): string {
    if (Array.isArray(raw)) {
        return 'a list';
    }
    const named: Readonly<Record<string, string>> = {
        boolean: 'a yes or no',
        number: 'a number',
        object: 'an object',
        string: 'a text',
    };
    return named[typeof raw] ?? `a ${typeof raw}`;
}

function into(raw: unknown, type: string, at: string): void {
    if (raw === null) {
        return;
    }
    const holds = held(type);
    const item = itemOf(holds);
    if (item !== undefined) {
        if (!Array.isArray(raw)) {
            throw new TypeError(`${at}: json: a list is written where ${holds} is held`);
        }
        for (const [index, one] of raw.entries()) {
            into(one, item, `${at}[${String(index)}]`);
        }
        return;
    }
    const union = unionOf(holds);
    if (union !== undefined) {
        intoClosed(raw, union, at);
        return;
    }
    if (declared.fields.has(holds)) {
        intoStruct(raw, holds, at);
        return;
    }
    const leaf = leafOf(holds);
    if (leaf !== undefined) {
        if (typeof raw !== leaf) {
            throw new TypeError(`${at}: json: ${writtenAs(raw)} is written where ${holds} is held`);
        }
        return;
    }
    if (objectOf(raw) !== undefined && !holds.startsWith('Readonly<Record<')) {
        throw new TypeError(`${at}: json: an object is written where ${holds} is held`);
    }
}

function intoClosed(raw: unknown, union: string, at: string): void {
    const keys = objectOf(raw);
    if (keys === undefined) {
        throw new TypeError(`${at}: json: no object is written where page.${union} is held`);
    }
    const said = keys.kind;
    if (typeof said !== 'string') {
        throw new TypeError(`${at}: says no kind`);
    }
    const kind = (closed[union] ?? []).find((name) => declared.words.get(name) === said);
    if (kind === undefined) {
        throw new TypeError(`${at}: the kind "${said}" is none of page.${union}`);
    }
    intoFields(keys, kind, `${at}.${said}`);
}

function isKind(type: string): boolean {
    return Object.values(closed).some((members) => members.includes(type));
}

// invariant: a value of a closed list held by its own type, as a card holds the switch a setting is changed with,
// still says its kind: the word is the one of its type, and it is read off before its fields.
function intoStruct(raw: unknown, type: string, at: string): void {
    const keys = objectOf(raw);
    if (keys === undefined) {
        throw new TypeError(`${at}: json: no object is written where page.${type} is held`);
    }
    const word = isKind(type) ? declared.words.get(type) : undefined;
    if (word !== undefined && keys.kind !== word) {
        throw new TypeError(
            `${at}: says the kind ${JSON.stringify(keys.kind ?? '')}, where its place holds a ${JSON.stringify(word)}`,
        );
    }
    intoFields(keys, type, at);
}

function intoFields(keys: Readonly<Record<string, unknown>>, type: string, at: string): void {
    const fields = (declared.fields.get(type) ?? []).filter(
        (field) => field.key !== 'kind' || !isKind(type),
    );
    for (const field of fields) {
        if (Object.hasOwn(keys, field.key)) {
            into(keys[field.key], field.type, `${at}.${field.key}`);
        }
    }
    const left = Object.keys(keys)
        .filter(
            (key) =>
                !fields.some((field) => field.key === key) && !(key === 'kind' && isKind(type)),
        )
        .toSorted();
    if (left.length > 0) {
        throw new TypeError(`${at}: the kernel has no place for [${left.join(' ')}]`);
    }
}

// invariant: the document read is judged whole, or the reading throws and no page is handed.
function judged(read: unknown): asserts read is Page {
    intoStruct(read, 'Document', 'document');
}

// invariant: a document written as the desktop app writes one is read into the kernel's own types, so the kernel
// judges it: each value of a closed list by the word under its `kind`, each text, number and yes or no by its kind, and
// a key the kernel has no place for refused.
export function document(raw: string): Page {
    const read: unknown = JSON.parse(raw);
    judged(read);
    return read;
}
