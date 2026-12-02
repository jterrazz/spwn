import { always, fielded, limited, shaped, sometimes } from './shape.ts';
import type { Field, Shape } from './shape.ts';

const carries: unique symbol = Symbol('carries');

// value: a document the wire carries, declared once as a value: its shape as two builds compare it, and, as a type
// alone, the value it carries, so what is declared and what is handed across cannot disagree.
export type Wired<T> = {
    readonly [carries]?: T;
    readonly described: (
        seen: readonly string[],
        written: Readonly<Record<string, string>>,
    ) => Shape;
};

export type Carried<W> = W extends Wired<infer T> ? T : never;

function form<T>(
    made: (seen: readonly string[], written: Readonly<Record<string, string>>) => Shape,
): Wired<T> {
    return { described: made };
}

// value: a key of a document that may be left out: Go's `omitempty`, `omitzero`, or a pointer.
export type Sometimes<T> = { readonly sometimes: Wired<T> };

type Keyed = Readonly<Record<string, Sometimes<unknown> | Wired<unknown>>>;

type Always<F extends Keyed> = {
    readonly [K in keyof F as F[K] extends Sometimes<unknown> ? never : K]: Carried<F[K]>;
};

type Maybe<F extends Keyed> = {
    readonly [K in keyof F as F[K] extends Sometimes<unknown> ? K : never]?: F[K] extends Sometimes<
        infer T
    >
        ? T
        : never;
};

type Flat<T> = { [K in keyof T]: T[K] };

export type DocumentOf<F extends Keyed> = Flat<Always<F> & Maybe<F>>;

function words(listed: readonly string[]): Shape {
    return shaped('word', {
        words: listed.toSorted(byBytes).map((value) => ({ says: '', value })),
    });
}

function byBytes(one: string, other: string): number {
    return Buffer.compare(Buffer.from(one), Buffer.from(other));
}

function fieldsOf(
    fields: Keyed,
    seen: readonly string[],
    written: Readonly<Record<string, string>>,
): Field[] {
    const listed = Object.entries(fields).map(([key, held]) =>
        'sometimes' in held
            ? fielded(key, held.sometimes.described(seen, {}), sometimes)
            : fielded(key, held.described(seen, {}), always),
    );
    for (const [key, word] of Object.entries(written)) {
        if (!listed.some((one) => one.key === key)) {
            listed.push(fielded(key, words([word]), always));
        }
    }
    return listed.toSorted((a, b) => byBytes(a.key, b.key));
}

// value: the forms a document of the wire is declared with, each described as the oracle's describer reads the Go
// type it replaces: a text, a closed list of words, a yes or no, a number, bytes and an instant (each a text held to
// its limit), anything at all, a list, a map of texts to one form, the variants of a union, a document by its keys,
// a key that may be left out, and a document held again inside itself.
export const wire = {
    any: (): Wired<unknown> => form(() => shaped('any')),
    bool: (): Wired<boolean> => form(() => shaped('yes-or-no')),
    bytes: (): Wired<string> => form(() => shaped('text', { limits: [limited('bytes')] })),
    document: <const F extends Keyed>(name: string, fields: F): Wired<DocumentOf<F>> =>
        form((seen, written) =>
            seen.includes(name)
                ? shaped('object', { limits: [limited('again', { pattern: name })] })
                : shaped('object', { fields: fieldsOf(fields, [...seen, name], written) }),
        ),
    instant: (): Wired<string> => form(() => shaped('text', { limits: [limited('instant')] })),
    lazy: <T>(held: () => Wired<T>): Wired<T> =>
        form((seen, written) => held().described(seen, written)),
    list: <T>(of: Wired<T>): Wired<readonly T[]> =>
        form((seen) => shaped('list', { of: of.described(seen, {}) })),
    map: <T>(of: Wired<T>): Wired<Readonly<Record<string, T>>> =>
        form((seen) => shaped('map', { of: of.described(seen, {}) })),
    number: (): Wired<number> => form(() => shaped('number')),
    sometimes: <T>(held: Wired<T>): Sometimes<T> => ({ sometimes: held }),
    text: (): Wired<string> => form(() => shaped('text')),
    variants: <const K extends string, const V extends Readonly<Record<string, Wired<object>>>>(
        key: K,
        variants: V,
    ): Wired<
        { [W in keyof V & string]: Flat<Carried<V[W]> & Readonly<Record<K, W>>> }[keyof V & string]
    > =>
        form((seen) =>
            shaped('one-of', {
                fields: Object.entries(variants)
                    .map(([word, held]) =>
                        fielded(word, held.described(seen, { [key]: word }), sometimes),
                    )
                    .toSorted((a, b) => byBytes(a.key, b.key)),
            }),
        ),
    words: <const W extends string>(...listed: readonly W[]): Wired<W> => form(() => words(listed)),
};

// invariant: a document is described by what its JSON carries, never by how it is written: a key by its name, absent
// when it may be left out, a key a document writes of itself (the word of its variant) as that word, a closed list
// by its words and a union by its variants; the order of the keys and the names of the documents are left out.
export function describe<T>(declared: Wired<T>): Shape {
    return declared.described([], {});
}
