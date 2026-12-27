type Keywords = Readonly<Record<string, unknown>>;

function keyed(value: unknown): value is Keywords {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function listed(value: unknown): readonly unknown[] {
    return Array.isArray(value) ? value : [];
}

function typed(value: unknown): string {
    if (value === null) {
        return 'null';
    }
    return Array.isArray(value) ? 'array' : typeof value;
}

type Judge = (said: unknown, value: unknown, beside: Keywords) => boolean;

const every = (said: unknown, values: readonly unknown[]): boolean =>
    values.every((one) => accepts(said, one));

// value: the keywords of JSON Schema 2020-12 the program writes, each as the specification says it judges a value: a
// keyword of one type of value judges no other.
const keywords: Readonly<Record<string, Judge>> = {
    additionalProperties: (said, value, beside) =>
        !keyed(value) ||
        Object.entries(value).every(
            ([key, held]) =>
                (keyed(beside.properties) && Object.hasOwn(beside.properties, key)) ||
                accepts(said, held),
        ),
    allOf: (said, value) => listed(said).every((one) => accepts(one, value)),
    const: (said, value) => Bun.deepEquals(said, value, true),
    enum: (said, value) => listed(said).some((one) => Bun.deepEquals(one, value, true)),
    items: (said, value) => every(said, listed(value)),
    minItems: (said, value) => !Array.isArray(value) || value.length >= Number(said),
    minLength: (said, value) =>
        typeof value !== 'string' || Array.from(value).length >= Number(said),
    oneOf: (said, value) => listed(said).filter((one) => accepts(one, value)).length === 1,
    pattern: (said, value) =>
        typeof value !== 'string' || new RegExp(String(said), 'u').test(value),
    properties: (said, value) =>
        !keyed(value) ||
        !keyed(said) ||
        Object.entries(said).every(
            ([key, one]) => !Object.hasOwn(value, key) || accepts(one, value[key]),
        ),
    propertyNames: (said, value) => !keyed(value) || every(said, Object.keys(value)),
    required: (said, value) =>
        !keyed(value) || listed(said).every((key) => Object.hasOwn(value, String(key))),
    type: (said, value) => typed(value) === said,
    uniqueItems: (said, value) =>
        said !== true ||
        listed(value).every((one, at) =>
            listed(value)
                .slice(at + 1)
                .every((other) => !Bun.deepEquals(one, other, true)),
        ),
};

// value: what says something of the schema and judges nothing.
const words = new Set([
    '$schema',
    'default',
    'description',
    'title',
    'x-spwn-role',
    'x-spwn-rules',
]);

// value: whether a value is one the schema accepts, judged from the specification of JSON Schema and from nothing of
// this program. A keyword it does not know is refused, never passed over.
export function accepts(schema: unknown, value: unknown): boolean {
    if (typeof schema === 'boolean') {
        return schema;
    }
    if (!keyed(schema)) {
        throw new TypeError(`${JSON.stringify(schema)} is no schema`);
    }
    return Object.entries(schema)
        .filter(([keyword]) => !words.has(keyword))
        .every(([keyword, said]) => {
            const judge = keywords[keyword];
            if (judge === undefined) {
                throw new TypeError(`the schema says \`${keyword}\`, which no judge reads`);
            }
            return judge(said, value, schema);
        });
}

// value: each schema that says one structural thing less than the one given: one keyword taken out, or one item of
// what it requires or lists; with where it was.
export function weakened(schema: unknown, at = ''): readonly (readonly [string, unknown])[] {
    if (Array.isArray(schema)) {
        return schema.flatMap((one, i) =>
            weakened(one, `${at}/${String(i)}`).map(
                ([where, less]) => [where, schema.with(i, less)] as const,
            ),
        );
    }
    if (!keyed(schema)) {
        return [];
    }
    return Object.entries(schema).flatMap(([keyword, said]): (readonly [string, unknown])[] => {
        const where = `${at}/${keyword}`;
        const put = (less: unknown): Keywords => ({ ...schema, [keyword]: less });
        const { [keyword]: _, ...without } = schema;
        if (keyword === 'properties' && keyed(said)) {
            return Object.entries(said).flatMap(([key, one]) =>
                weakened(one, `${where}/${key}`).map(
                    ([deep, less]) => [deep, put({ ...said, [key]: less })] as const,
                ),
            );
        }
        if (!Object.hasOwn(keywords, keyword)) {
            return [];
        }
        if (keyword === 'required') {
            return listed(said).map(
                (key) =>
                    [
                        `${where}/${String(key)}`,
                        put(listed(said).filter((one) => one !== key)),
                    ] as const,
            );
        }
        const deeper = weakened(said, where).map(([deep, less]) => [deep, put(less)] as const);
        return keyword === 'items' ? deeper : [[where, without], ...deeper];
    });
}
