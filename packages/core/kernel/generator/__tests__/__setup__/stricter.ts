type Keyed = Readonly<Record<string, unknown>>;

// value: a schema that says one thing otherwise than the one it was made of, and where.
export type Drift = readonly [where: string, schema: unknown];

function keyed(value: unknown): value is Keyed {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function listed(value: unknown): readonly unknown[] {
    return Array.isArray(value) ? value : [];
}

// value: what one keyword says once it says one thing more: a word fewer in a list, a longer text, one item more, a
// pattern nothing filled fits.
function tighter(keyword: string, said: unknown): Drift[] {
    if (keyword === 'enum' || keyword === 'oneOf') {
        return listed(said).map((one, at) => [
            `${keyword} without ${keyed(one) ? String(at) : String(one)}`,
            listed(said).toSpliced(at, 1),
        ]);
    }
    if (keyword === 'minItems' || keyword === 'minLength') {
        return [[`${keyword} and one more`, Number(said) + 1]];
    }
    return keyword === 'pattern' ? [['pattern of nothing', '^$']] : [];
}

// value: the limits a type may have and this schema does not give it.
function limits(schema: Keyed): Keyed {
    const absent: Readonly<Record<string, Keyed>> = {
        array: { minItems: 1, uniqueItems: true },
        string: { minLength: 1 },
    };
    const own = absent[String(schema.type)] ?? {};
    const said = Object.hasOwn(schema, 'enum') || Object.hasOwn(schema, 'pattern');
    return said
        ? {}
        : Object.fromEntries(Object.entries(own).filter(([key]) => !Object.hasOwn(schema, key)));
}

// value: each schema that says one thing more than the one given: a word taken out of a list, a limit raised or put
// where there is none, a key required that was not.
export function strengthened(schema: unknown, at = ''): readonly Drift[] {
    if (Array.isArray(schema)) {
        return schema.flatMap((one, i) =>
            strengthened(one, `${at}/${String(i)}`).map(([where, more]): Drift => [
                where,
                schema.with(i, more),
            ]),
        );
    }
    if (!keyed(schema)) {
        return [];
    }
    const required = listed(schema.required);
    const loose = keyed(schema.properties)
        ? Object.keys(schema.properties).filter((key) => !required.includes(key))
        : [];
    return [
        ...loose.map((key): Drift => [
            `${at}/required with ${key}`,
            { ...schema, required: [...required, key] },
        ]),
        ...Object.entries(limits(schema)).map(([key, limit]): Drift => [
            `${at}/${key} put`,
            { ...schema, [key]: limit },
        ]),
        ...Object.entries(schema).flatMap(([keyword, said]): readonly Drift[] => [
            ...tighter(keyword, said).map(([what, more]): Drift => [
                `${at}/${what}`,
                { ...schema, [keyword]: more },
            ]),
            ...within(keyword, said, `${at}/${keyword}`).map(([where, more]): Drift => [
                where,
                { ...schema, [keyword]: more },
            ]),
        ]),
    ];
}

function within(keyword: string, said: unknown, at: string): readonly Drift[] {
    if (keyword === 'properties' && keyed(said)) {
        return Object.entries(said).flatMap(([key, one]) =>
            strengthened(one, `${at}/${key}`).map(([where, more]): Drift => [
                where,
                { ...said, [key]: more },
            ]),
        );
    }
    const deeper = ['additionalProperties', 'allOf', 'items', 'oneOf', 'propertyNames'];
    return deeper.includes(keyword) ? strengthened(said, at) : [];
}
