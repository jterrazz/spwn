import { fold } from '../kernel/call/json.ts';
import type { Wired } from '../kernel/schema/schema.ts';
import type { Shape } from '../kernel/schema/shape.ts';

type Keyed = Readonly<Record<string, unknown>>;

function isKeyed(value: unknown): value is Keyed {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function kindOf(value: unknown): string {
    if (Array.isArray(value)) {
        return 'a list';
    }
    if (isKeyed(value)) {
        return 'a document';
    }
    if (typeof value === 'string') {
        return 'a text';
    }
    return typeof value === 'boolean' ? 'a yes or no' : 'a number';
}

function at(path: string): string {
    return path === '' ? 'the document' : path;
}

function wrong(value: unknown, path: string, wanted: string): Error {
    return new Error(`json: ${at(path)} holds ${kindOf(value)}, not ${wanted}`);
}

function joined(path: string, key: string): string {
    return path === '' ? key : `${path}.${key}`;
}

const base64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u;
const instant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u;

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

// value: a text, held to the limit its shape says: bytes are base64, an instant is written as RFC 3339 writes one.
function text(value: unknown, shape: Shape, path: string): string {
    if (typeof value !== 'string') {
        throw wrong(value, path, 'a text');
    }
    const limits = new Set(shape.limits.map((one) => one.rule));
    if (limits.has('bytes') && !base64.test(value)) {
        throw new Error(`json: ${at(path)} holds a text that is no bytes in base64`);
    }
    if (limits.has('instant') && !instant.test(value)) {
        throw new Error(`json: ${at(path)} holds a text that is no instant of RFC 3339`);
    }
    return value;
}

// invariant: a key of a document names a key its shape declares, the key itself first, then in any case as Go matches
// it; a key no declared key names refuses the document in Go's words, of two keys that name one the last is read, and
// a key that may be left out and is given `null` is left out.
function keyed(value: Keyed, shape: Shape, path: string): Keyed {
    if (shape.limits.some((one) => one.rule === 'again')) {
        throw new Error(`json: ${at(path)} holds itself again, which no shape here reads`);
    }
    const read = new Map<string, unknown>(
        shape.fields
            .filter((field) => field.presence !== 'optional')
            .map((field) => [field.key, empty(field.shape)]),
    );
    for (const [key, given] of Object.entries(value)) {
        const field =
            shape.fields.find((one) => one.key === key) ??
            shape.fields.find((one) => fold(one.key) === fold(key));
        if (field === undefined) {
            throw new Error(`json: unknown field ${JSON.stringify(key)}`);
        }
        read.delete(field.key);
        if (field.presence !== 'optional' || given !== null) {
            read.set(field.key, held(given, field.shape, joined(path, field.key)));
        }
    }
    return Object.fromEntries(read);
}

// value: the variant of a union a document is, by the key every variant writes its word under.
function variant(value: Keyed, shape: Shape, path: string): Keyed {
    const said = shape.fields.flatMap((arm) =>
        arm.shape.fields.filter((one) => one.shape.words.some((word) => word.value === arm.key)),
    );
    const key = said[0]?.key ?? '';
    const arm = shape.fields.find((one) => one.key === value[key]);
    if (arm === undefined) {
        const arms = shape.fields.map((one) => one.key).join(', ');
        throw new Error(`json: ${at(joined(path, key))} says none of ${arms}`);
    }
    return keyed(value, arm.shape, path);
}

// value: how a value that is given is read, by the form of its shape; a form not listed is anything at all.
const readers: Readonly<Record<string, (value: unknown, shape: Shape, path: string) => unknown>> = {
    list: (value, shape, path) => {
        if (!Array.isArray(value)) {
            throw wrong(value, path, 'a list');
        }
        return value.map((item: unknown) => held(item, shape.of ?? shape, path));
    },
    map: (value, shape, path) => {
        if (!isKeyed(value)) {
            throw wrong(value, path, 'a map');
        }
        const entries = Object.entries(value);
        return Object.fromEntries(
            entries.map(([key, item]) => [key, held(item, shape.of ?? shape, joined(path, key))]),
        );
    },
    number: (value, _shape, path) => {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
            throw wrong(value, path, 'a number');
        }
        return value;
    },
    object: (value, shape, path) => {
        if (!isKeyed(value)) {
            throw wrong(value, path, 'a document');
        }
        return keyed(value, shape, path);
    },
    'one-of': (value, shape, path) => {
        if (!isKeyed(value)) {
            throw wrong(value, path, 'a document');
        }
        return variant(value, shape, path);
    },
    text,
    word: text,
    'yes-or-no': (value, _shape, path) => {
        if (typeof value !== 'boolean') {
            throw wrong(value, path, 'a yes or no');
        }
        return value;
    },
};

// invariant: `null` leaves a value empty, as Go leaves the field it decodes `null` into.
function held(value: unknown, shape: Shape, path: string): unknown {
    if (value === null) {
        return empty(shape);
    }
    const reader = Object.hasOwn(readers, shape.form) ? readers[shape.form] : undefined;
    return reader === undefined ? value : reader(value, shape, path);
}

// invariant: a value read through the shape of its declaration is the value the declaration carries.
function carried<T>(_read: unknown, _declared: Wired<T>): _read is T {
    return true;
}

// invariant: a document is one JSON value read whole by its declaration, as `bind.go`'s `strict` decodes into a type
// with unknown fields disallowed: nothing given is `EOF`, a key the declaration does not hold refuses it, and so does a
// value of another kind, in the port's own words; a key it does not give holds its empty value.
export function strict<T>(raw: string, declared: Wired<T>): T {
    if (raw.trim() === '') {
        throw new Error('EOF');
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        throw new Error('json: it is not one JSON document');
    }
    const read = held(parsed, declared.described([], {}), '');
    if (!carried(read, declared)) {
        throw new Error('json: the document is not the one declared');
    }
    return read;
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
