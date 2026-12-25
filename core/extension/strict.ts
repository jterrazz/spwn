import { fold } from '../kernel/call/json.ts';
import { parsed, whole } from '../kernel/channel/strict.ts';
import type { Value } from '../kernel/channel/strict.ts';
import { wholeOf } from '../kernel/schema/schema.ts';
import type { Wired } from '../kernel/schema/schema.ts';
import type { Shape } from '../kernel/schema/shape.ts';

function isNull(value: Value): boolean {
    return value.kind === 'scalar' && value.raw === 'null';
}

function isText(value: Value): boolean {
    return value.kind === 'scalar' && value.raw.startsWith('"');
}

function kindOf(value: Value): string {
    if (value.kind === 'array') {
        return 'a list';
    }
    if (value.kind === 'object') {
        return 'a document';
    }
    if (isText(value)) {
        return 'a text';
    }
    return /^[tf]/u.test(value.raw) ? 'a yes or no' : 'a number';
}

function at(path: string): string {
    return path === '' ? 'the document' : path;
}

function wrong(value: Value, path: string, wanted: string): Error {
    return new Error(`json: ${at(path)} holds ${kindOf(value)}, not ${wanted}`);
}

function joined(path: string, key: string): string {
    return path === '' ? key : `${path}.${key}`;
}

const base64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u;
const instant =
    /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})T(?<hour>\d{1,2}):(?<minute>\d{2}):(?<second>\d{2})(?:[.,]\d+)?(?:Z|[+-](?<zoneHour>\d{2}):(?<zoneMinute>\d{2}))$/u;

function daysIn(year: number, month: number): number {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return month === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
}

// invariant: an instant is written as RFC 3339 writes one and each part is in its range, as `time.Time` reads it: a
// month 1 to 12, a day of that month in that year, an hour 0 to 23 of one digit or two, a minute and a second 0 to 59,
// a fraction after a point or a comma, and `Z` or an offset of at most 24 hours and 60 minutes.
function isInstant(read: string): boolean {
    const parts = instant.exec(read)?.groups;
    if (parts === undefined) {
        return false;
    }
    const part = (name: string): number => Number(parts[name] ?? 0);
    const month = part('month');
    const day = part('day');
    return (
        month >= 1 &&
        month <= 12 &&
        day >= 1 &&
        day <= daysIn(part('year'), month) &&
        part('hour') <= 23 &&
        part('minute') <= 59 &&
        part('second') <= 59 &&
        part('zoneHour') <= 24 &&
        part('zoneMinute') <= 60
    );
}

// value: what a key holds when its document does not give it, as Go leaves a field it does not read: an empty text,
// 0, no, an empty list or map, nothing, and a document whose every key a document must write is empty.
const empties: Readonly<Record<string, (shape: Shape) => unknown>> = {
    list: () => [],
    map: () => ({}),
    number: () => 0,
    object: (shape) =>
        Object.fromEntries(
            shape.fields
                .filter((field) => field.presence !== 'optional')
                .map((field) => [field.key, empty(field.shape)]),
        ),
    'one-of': () => ({}),
    text: () => '',
    word: () => '',
    'yes-or-no': () => false,
};

function empty(shape: Shape): unknown {
    return Object.hasOwn(empties, shape.form) ? empties[shape.form]?.(shape) : null;
}

function unquoted(value: Value): string {
    const read: unknown = JSON.parse(value.raw);
    return typeof read === 'string' ? read : '';
}

// value: a text, held to the limit its shape says: a word is one of the closed list, bytes are base64, an instant is
// written as RFC 3339 writes one.
function text(value: Value, shape: Shape, path: string): string {
    if (!isText(value)) {
        throw wrong(value, path, 'a text');
    }
    const read = unquoted(value);
    if (shape.form === 'word' && !shape.words.some((word) => word.value === read)) {
        const listed = shape.words.map((word) => word.value).join(', ');
        throw new Error(
            `json: ${at(path)} holds ${JSON.stringify(read)}, which is none of ${listed}`,
        );
    }
    const limits = new Set(shape.limits.map((one) => one.rule));
    if (limits.has('bytes') && !base64.test(read)) {
        throw new Error(`json: ${at(path)} holds a text that is no bytes in base64`);
    }
    if (limits.has('instant') && !isInstant(read)) {
        throw new Error(`json: ${at(path)} holds a text that is no instant of RFC 3339`);
    }
    return read;
}

// invariant: a key of a document names a key its shape declares, the key itself first, then in any case as Go matches
// it; a key no declared key names refuses the document in Go's words, a key written again, in any case, refuses it
// where Go read the last, and a key that may be left out and is given `null` is left out.
function keyed(value: Value, shape: Shape, path: string): Readonly<Record<string, unknown>> {
    if (value.kind !== 'object') {
        throw wrong(value, path, 'a document');
    }
    if (shape.limits.some((one) => one.rule === 'again')) {
        throw new Error(`json: ${at(path)} holds itself again, which no shape here reads`);
    }
    const read = new Map<string, unknown>(
        shape.fields
            .filter((field) => field.presence !== 'optional')
            .map((field) => [field.key, empty(field.shape)]),
    );
    const written = new Set<string>();
    for (const entry of value.entries) {
        const field =
            shape.fields.find((one) => one.key === entry.key) ??
            shape.fields.find((one) => fold(one.key) === fold(entry.key));
        if (field === undefined) {
            throw new Error(`json: unknown field ${JSON.stringify(entry.key)}`);
        }
        if (written.has(field.key)) {
            throw new Error(
                `json: the key ${JSON.stringify(entry.key)} writes a field written before`,
            );
        }
        written.add(field.key);
        read.delete(field.key);
        if (field.presence !== 'optional' || !isNull(entry.value)) {
            read.set(field.key, held(entry.value, field.shape, joined(path, field.key)));
        }
    }
    return Object.fromEntries(read);
}

// value: the variant of a union a document is, by the key every variant writes its word under.
function variant(value: Value, shape: Shape, path: string): Readonly<Record<string, unknown>> {
    if (value.kind !== 'object') {
        throw wrong(value, path, 'a document');
    }
    const said = shape.fields.flatMap((arm) =>
        arm.shape.fields.filter((one) => one.shape.words.some((word) => word.value === arm.key)),
    );
    const key = said[0]?.key ?? '';
    const written = value.entries.find((one) => one.key === key)?.value;
    const word = written !== undefined && isText(written) ? unquoted(written) : undefined;
    const arm = shape.fields.find((one) => one.key === word);
    if (arm === undefined) {
        const arms = shape.fields.map((one) => one.key).join(', ');
        throw new Error(`json: ${at(joined(path, key))} says none of ${arms}`);
    }
    return keyed(value, arm.shape, path);
}

function opened(value: Value, shape: Shape, path: string): readonly unknown[] {
    if (value.kind !== 'array') {
        throw wrong(value, path, 'a list');
    }
    return value.items.map((item) => held(item, shape.of ?? shape, path));
}

function mapped(value: Value, shape: Shape, path: string): Readonly<Record<string, unknown>> {
    if (value.kind !== 'object') {
        throw wrong(value, path, 'a map');
    }
    const read = new Map<string, unknown>();
    for (const entry of value.entries) {
        if (read.has(entry.key)) {
            throw new Error(`json: the key ${JSON.stringify(entry.key)} is written twice`);
        }
        read.set(entry.key, held(entry.value, shape.of ?? shape, joined(path, entry.key)));
    }
    return Object.fromEntries(read);
}

// value: how a value that is given is read, by the form of its shape; a form not listed is anything at all.
const readers: Readonly<Record<string, (value: Value, shape: Shape, path: string) => unknown>> = {
    list: opened,
    map: mapped,
    number: (value, shape, path) => {
        const how = wholeOf(shape);
        if (how !== undefined) {
            return whole(value, at(path), how === 'integer');
        }
        const read = Number(value.raw);
        if (value.kind !== 'scalar' || isText(value) || !Number.isFinite(read)) {
            throw wrong(value, path, 'a number');
        }
        return read;
    },
    object: keyed,
    'one-of': variant,
    text,
    word: text,
    'yes-or-no': (value, _shape, path) => {
        if (value.kind !== 'scalar' || (value.raw !== 'true' && value.raw !== 'false')) {
            throw wrong(value, path, 'a yes or no');
        }
        return value.raw === 'true';
    },
};

// invariant: `null` leaves a value empty, as Go leaves the field it decodes `null` into.
function held(value: Value, shape: Shape, path: string): unknown {
    if (isNull(value)) {
        return empty(shape);
    }
    const reader = Object.hasOwn(readers, shape.form) ? readers[shape.form] : undefined;
    return reader === undefined ? (JSON.parse(value.raw) as unknown) : reader(value, shape, path);
}

// invariant: a value read through the shape of its declaration is the value the declaration carries.
function carried<T>(_read: unknown, _declared: Wired<T>): _read is T {
    return true;
}

// invariant: a document is one JSON value read whole by its declaration, as `bind.go`'s `strict` decodes into a type
// with unknown fields disallowed: nothing given is `EOF`, a key the declaration does not hold refuses it, and so does a
// value of another kind, in the port's own words; a key it does not give holds its empty value.
// The declaration is described once, however many documents the reader is given.
export function readerOf<T>(declared: Wired<T>): (raw: string) => T {
    const shape = declared.described([], {});
    return (raw) => {
        if (raw.trim() === '') {
            throw new Error('EOF');
        }
        const read = held(parsed(raw), shape, '');
        if (!carried(read, declared)) {
            throw new Error('json: the document is not the one declared');
        }
        return read;
    };
}

// value: one document read by its declaration.
export function strict<T>(raw: string, declared: Wired<T>): T {
    return readerOf(declared)(raw);
}

// value: the refusal of a read as Go answers an error alone: none when it reads.
export function refusal(read: () => unknown): Error | undefined {
    try {
        read();
        return undefined;
    } catch (error) {
        return error instanceof Error ? error : new Error(String(error));
    }
}

// value: a read whose refusal is named by what it read, as Go wraps an error with `%s: %w`.
export function named<T>(name: string, read: () => T): T {
    try {
        return read();
    } catch (error) {
        const said = error instanceof Error ? error.message : String(error);
        throw new Error(`${name}: ${said}`, { cause: error });
    }
}
