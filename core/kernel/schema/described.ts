import { always, fielded, limited, shaped, sometimes } from './shape.ts';
import type { Field, Shape } from './shape.ts';

const carries: unique symbol = Symbol('carries');

// value: a named document of the wire as it is declared: this one value is its identity wherever it is held, as the
// oracle tells a Go type by its package and its name, so two documents of one name declared apart are two documents;
// its name alone is what the wire writes. A document of the kernel is the vocabulary every channel speaks, owned by none.
export type Named = { readonly kernel: boolean; readonly name: string };

// value: what a document holds as the wire carries it: its name when it is a named document, the form a list or a map
// holds once opened, and the forms its keys and its variants hold.
export type Holding = {
    readonly held: readonly Wired<unknown>[];
    readonly named: Named | undefined;
    readonly opens: undefined | Wired<unknown>;
};

// value: a document the wire carries, declared once as a value: its shape as two builds compare it, what it holds,
// and, as a type alone, the value it carries, so what is declared and what is handed across cannot disagree.
export type Wired<T> = {
    readonly [carries]?: T;
    readonly described: (
        seen: readonly string[],
        written: Readonly<Record<string, string>>,
    ) => Shape;
    readonly holds: () => Holding;
};

export type Carried<W> = W extends Wired<infer T> ? T : never;

function holding(given: Partial<Holding>): Holding {
    return Object.freeze({
        held: Object.freeze([...(given.held ?? [])]),
        named: given.named,
        opens: given.opens,
    });
}

const nothing = holding({});

// value: how a whole number is written, by the shape that describes it: `integer` reads as Go reads an `int`, `unsigned`
// as a `uint`. The word sits on the shape under a symbol that is no enumerable key, never among its fields, since Go's
// describer says `number` of both and so do two builds that compare what they describe.
export type Whole = 'integer' | 'unsigned';

const wholeKey: unique symbol = Symbol('whole');

type Marked = Shape & { readonly [wholeKey]?: Whole };

function whole(how: Whole): Wired<number> {
    return form(() => Object.defineProperty(shaped('number'), wholeKey, { value: how }));
}

// value: whether a shape of the number form is a whole one, and which.
export function wholeOf(shape: Shape): undefined | Whole {
    return (shape as Marked)[wholeKey];
}

function form<T>(
    made: (seen: readonly string[], written: Readonly<Record<string, string>>) => Shape,
    holds: () => Holding = () => nothing,
): Wired<T> {
    return Object.freeze({ described: made, holds });
}

// value: a key of a document that may be left out: Go's `omitempty`, `omitzero`, or a pointer.
type Sometimes<T> = { readonly sometimes: Wired<T> };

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

type DocumentOf<F extends Keyed> = Flat<Always<F> & Maybe<F>>;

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
// invariant: a document of no name is never held again inside itself, so it is never said `again` and has no
// identity: what holds it owns it, as a Go struct of no name is no type of its own.
function documentOf<F extends Keyed>(named: Named | undefined, fields: F): Wired<DocumentOf<F>> {
    const name = named?.name ?? '';
    const keyed = Object.values(fields).map((held) =>
        'sometimes' in held ? held.sometimes : held,
    );
    return form(
        (seen, written) =>
            name !== '' && seen.includes(name)
                ? shaped('object', { limits: [limited('again', { pattern: name })] })
                : shaped('object', {
                      fields: fieldsOf(fields, name === '' ? seen : [...seen, name], written),
                  }),
        () => holding({ held: keyed, named }),
    );
}

function nameOf(name: string, kernel: boolean): Named | undefined {
    return name === '' ? undefined : Object.freeze({ kernel, name });
}

// value: the forms a document of the wire is declared with, each described as the oracle's describer reads the Go
// type it replaces: a text, a closed list of words, a yes or no, a number, a whole number signed or not (all described
// as a number), bytes and an instant (each a text held to its limit), anything at all, a list, a map of texts to one
// form, the variants of a union, a document by its keys, a document of the kernel, a key that may be left out, and a
// document held again inside itself.
export const wire = {
    any: (): Wired<unknown> => form(() => shaped('any')),
    bool: (): Wired<boolean> => form(() => shaped('yes-or-no')),
    bytes: (): Wired<string> => form(() => shaped('text', { limits: [limited('bytes')] })),
    document: <const F extends Keyed>(name: string, fields: F): Wired<DocumentOf<F>> =>
        documentOf(nameOf(name, false), fields),
    instant: (): Wired<string> => form(() => shaped('text', { limits: [limited('instant')] })),
    integer: (): Wired<number> => whole('integer'),
    lazy: <T>(held: () => Wired<T>): Wired<T> =>
        form(
            (seen, written) => held().described(seen, written),
            () => held().holds(),
        ),
    list: <T>(of: Wired<T>): Wired<readonly T[]> =>
        form(
            (seen) => shaped('list', { of: of.described(seen, {}) }),
            () => holding({ opens: of }),
        ),
    map: <T>(of: Wired<T>): Wired<Readonly<Record<string, T>>> =>
        form(
            (seen) => shaped('map', { of: of.described(seen, {}) }),
            () => holding({ opens: of }),
        ),
    number: (): Wired<number> => form(() => shaped('number')),
    sometimes: <T>(held: Wired<T>): Sometimes<T> => ({ sometimes: held }),
    text: (): Wired<string> => form(() => shaped('text')),
    unsigned: (): Wired<number> => whole('unsigned'),
    variants: <const K extends string, const V extends Readonly<Record<string, Wired<object>>>>(
        key: K,
        variants: V,
    ): Wired<
        { [W in keyof V & string]: Flat<Carried<V[W]> & Readonly<Record<K, W>>> }[keyof V & string]
    > =>
        form(
            (seen) =>
                shaped('one-of', {
                    fields: Object.entries(variants)
                        .map(([word, held]) =>
                            fielded(word, held.described(seen, { [key]: word }), sometimes),
                        )
                        .toSorted((a, b) => byBytes(a.key, b.key)),
                }),
            () => holding({ held: Object.values(variants) }),
        ),
    vocabulary: <const F extends Keyed>(name: string, fields: F): Wired<DocumentOf<F>> =>
        documentOf(nameOf(name, true), fields),
    words: <const W extends string>(...listed: readonly W[]): Wired<W> => form(() => words(listed)),
};

const limitDocument = wire.vocabulary('Limit', {
    Min: wire.number(),
    Pattern: wire.text(),
    Rule: wire.text(),
    Says: wire.text(),
});

const meaningDocument = wire.vocabulary('Meaning', { Says: wire.text(), Value: wire.text() });

const choiceDocument = wire.vocabulary('Choice', {
    Arms: wire.list(wire.text()),
    ID: wire.text(),
    Says: wire.text(),
});

const acrossDocument = wire.vocabulary('Across', { At: wire.text(), ID: wire.text() });

const fieldDocument = wire.vocabulary('Field', {
    Default: wire.text(),
    Group: wire.text(),
    Key: wire.text(),
    Presence: wire.text(),
    Role: wire.number(),
    Says: wire.text(),
    Shape: wire.lazy(() => shapeDocument),
});

// value: a description as the wire carries it, the document of the kernel that two builds exchange to say what they
// read and answer: the oracle's `schema.Shape` as its describer reads it, its presence an open text.
export const shapeDocument: Wired<unknown> = wire.vocabulary('Shape', {
    Fields: wire.list(fieldDocument),
    Form: wire.text(),
    Groups: wire.list(choiceDocument),
    Limits: wire.list(limitDocument),
    Noun: wire.text(),
    Of: wire.sometimes(wire.lazy(() => shapeDocument)),
    Rules: wire.list(acrossDocument),
    Says: wire.text(),
    Words: wire.list(meaningDocument),
});

// invariant: a document is described by what its JSON carries, never by how it is written.
export function describe<T>(declared: Wired<T>): Shape {
    return declared.described([], {});
}
