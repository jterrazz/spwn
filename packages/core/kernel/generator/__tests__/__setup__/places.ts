import type { Shape } from '../../../schema/schema.ts';

type Keyed = Readonly<Record<string, unknown>>;

// value: one key of an object: whether every document writes it, and the keys of which it writes exactly one, with it
// among them, none for a key of its own.
export type Key = {
    readonly always: boolean;
    readonly among: readonly string[];
    readonly key: string;
    readonly place: Place;
};

// value: what a place of a document takes, in words neither the schema nor the description uses: both are read into
// them, each by its own reader, so either one that says more or less than the other shows.
export type Place =
    | { readonly form: 'either'; readonly of: readonly Place[] }
    | { readonly form: 'keys'; readonly keys: readonly Key[]; readonly rules: readonly string[] }
    | { readonly form: 'list'; readonly least: number; readonly of: Place; readonly once: boolean }
    | { readonly form: 'map'; readonly names: Place; readonly of: Place }
    | { readonly form: 'text'; readonly least: number; readonly pattern: string }
    | { readonly form: 'words'; readonly words: readonly unknown[] };

function keyed(value: unknown): Keyed {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new TypeError(`${JSON.stringify(value)} is no schema of a place`);
    }
    return { ...value };
}

function listed(value: unknown): readonly unknown[] {
    return Array.isArray(value) ? value : [];
}

const byKey = (a: Key, b: Key): number => (a.key < b.key ? -1 : 1);

function keysOf(schema: Keyed): Place {
    const always = listed(schema.required);
    const groups = listed(schema.allOf).map((group) =>
        listed(keyed(group).oneOf).flatMap((arm) => listed(keyed(arm).required).map(String)),
    );
    const keys = Object.entries(keyed(schema.properties)).map(([key, one]) => ({
        always: always.includes(key),
        among: groups.find((group) => group.includes(key)) ?? [],
        key,
        place: ofSchema(one),
    }));
    return {
        form: 'keys',
        keys: keys.toSorted(byKey),
        rules: listed(schema['x-spwn-rules']).map(String),
    };
}

// value: what the committed schema says each place takes.
export function ofSchema(written: unknown): Place {
    const schema = keyed(written);
    if (Object.hasOwn(schema, 'const')) {
        return { form: 'words', words: [schema.const] };
    }
    if (Array.isArray(schema.enum)) {
        return { form: 'words', words: schema.enum };
    }
    if (Array.isArray(schema.oneOf)) {
        return { form: 'either', of: schema.oneOf.map(ofSchema) };
    }
    switch (schema.type) {
        case 'array': {
            const [least, once] = [Number(schema.minItems ?? 0), schema.uniqueItems === true];
            return { form: 'list', least, of: ofSchema(schema.items), once };
        }
        case 'boolean': {
            return { form: 'words', words: [true, false] };
        }
        case 'object': {
            return schema.additionalProperties === false
                ? keysOf(schema)
                : {
                      form: 'map',
                      names: ofSchema(schema.propertyNames),
                      of: ofSchema(schema.additionalProperties),
                  };
        }
        case 'string': {
            const [least, pattern] = [Number(schema.minLength ?? 0), schema.pattern];
            return { form: 'text', least, pattern: typeof pattern === 'string' ? pattern : '' };
        }
        default: {
            throw new TypeError(`${JSON.stringify(written)} is of no type a document has`);
        }
    }
}

function limit(shape: Shape, rule: string): Shape['limits'][number] | undefined {
    return shape.limits.find((one) => one.rule === rule);
}

function textOf(shape: Shape): Place {
    return {
        form: 'text',
        least: limit(shape, 'empty-text')?.min ?? 0,
        pattern: limit(shape, 'does-not-fit')?.pattern ?? '',
    };
}

function heldBy(shape: Shape): Place {
    if (shape.of === null) {
        throw new TypeError(`a ${shape.form} is described with nothing in it`);
    }
    return ofShape(shape.of);
}

// value: what the program's own description says each place takes, `kind` the word its root is known by.
export function ofShape(shape: Shape, kind = ''): Place {
    switch (shape.form) {
        case 'list': {
            const list: Place = {
                form: 'list',
                least: limit(shape, 'too-few')?.min ?? 0,
                of: heldBy(shape),
                once: limit(shape, 'twice') !== undefined,
            };
            const alone = limit(shape, 'one-as-text') !== undefined;
            return alone ? { form: 'either', of: [heldBy(shape), list] } : list;
        }
        case 'map': {
            return { form: 'map', names: textOf(shape), of: heldBy(shape) };
        }
        case 'object': {
            const keys = shape.fields.map((field) => ({
                always: field.presence === 'required',
                among: shape.groups.find((one) => one.id === field.group)?.arms ?? [],
                key: field.key,
                place: ofShape(field.shape),
            }));
            const named: Key = {
                always: true,
                among: [],
                key: 'kind',
                place: { form: 'words', words: [kind] },
            };
            return {
                form: 'keys',
                keys: [...keys, ...(kind === '' ? [] : [named])].toSorted(byKey),
                rules: shape.rules.map((rule) => rule.id),
            };
        }
        case 'text': {
            return textOf(shape);
        }
        case 'word': {
            return { form: 'words', words: shape.words.map((word) => word.value) };
        }
        case 'yes-or-no': {
            return { form: 'words', words: [true, false] };
        }
        default: {
            throw new TypeError(`no document holds the form ${shape.form}`);
        }
    }
}

// value: the names of every rule across keys, at whatever place it stands.
export function rulesOf(place: Place): readonly string[] {
    switch (place.form) {
        case 'either': {
            return place.of.flatMap(rulesOf);
        }
        case 'keys': {
            return [...place.rules, ...place.keys.flatMap((one) => rulesOf(one.place))];
        }
        case 'list':
        case 'map': {
            return rulesOf(place.of);
        }
        default: {
            return [];
        }
    }
}
