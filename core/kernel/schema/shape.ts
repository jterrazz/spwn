// value: what a property is for, which decides the proofs it owes: `label` words a person reads, `link` the name of
// another document, `effect` what changes a system once applied, and so owes a proof on a system.
export const label = 0;
export const link = 1;
export const effect = 2;

export type Role = typeof effect | typeof label | typeof link;

export function roleWord(role: Role): string {
    return ['label', 'link', 'effect'][role] ?? '';
}

// value: one limit of a text or a list, by the rule that refuses what crosses it.
export type Limit = {
    readonly min: number;
    readonly pattern: string;
    readonly rule: string;
    readonly says: string;
};

export type Meaning = { readonly says: string; readonly value: string };

export const always = 'required';
export const sometimes = 'optional';
export const fallback = 'defaulted';
export const oneOf = 'one of a group';

export type Presence = typeof always | typeof fallback | typeof oneOf | typeof sometimes;

export type Field = {
    readonly default: string;
    // value: the group the key is an arm of, of which a document writes exactly one.
    readonly group: string;
    readonly key: string;
    readonly presence: Presence;
    readonly role: Role;
    readonly says: string;
    readonly shape: Shape;
};

export type Choice = {
    readonly arms: readonly string[];
    readonly id: string;
    readonly says: string;
};

export type Across = { readonly at: string; readonly id: string };

// value: one retired key: its path in the document, and the words that say what to write instead.
export type Hint = { readonly path: string; readonly says: string };

// value: what a type reads, as data: everything derived from a document is derived from this, never from the code
// that reads it. `form` is `text`, `yes-or-no`, `word`, `list` or `object` for a document a person writes, and also
// `number`, `map`, `any` or `one-of` for one the wire carries; `noun` is what an object is called in a sentence.
export type Shape = {
    readonly fields: readonly Field[];
    readonly form: string;
    readonly groups: readonly Choice[];
    readonly limits: readonly Limit[];
    readonly noun: string;
    readonly of: null | Shape;
    readonly rules: readonly Across[];
    readonly says: string;
    readonly words: readonly Meaning[];
};

export function shaped(form: string, given: Partial<Shape> = {}): Shape {
    return {
        fields: [],
        form,
        groups: [],
        limits: [],
        noun: '',
        of: null,
        rules: [],
        says: '',
        words: [],
        ...given,
    };
}

export function limited(rule: string, given: Partial<Limit> = {}): Limit {
    return { min: 0, pattern: '', rule, says: '', ...given };
}

export function fielded(
    key: string,
    shape: Shape,
    presence: Presence,
    given: Partial<Field> = {},
): Field {
    return { default: '', group: '', key, presence, role: label, says: '', shape, ...given };
}

type Listed = readonly unknown[];

function list<T>(
    items: readonly T[],
    empty: '[]' | 'null',
    each: (item: T) => unknown,
): Listed | null {
    return items.length === 0 && empty === 'null' ? null : items.map(each);
}

// value: the shape as Go's `encoding/json` writes the oracle's `schema.Shape`: its field names, in their order, a
// list with nothing in it written `null` as Go writes a list never made, or `[]` as the canonical form of a channel
// writes every list.
export function wireShape(shape: Shape, empty: '[]' | 'null'): unknown {
    return {
        Form: shape.form,
        Limits: list(shape.limits, empty, (one) => ({
            Rule: one.rule,
            Says: one.says,
            Pattern: one.pattern,
            Min: one.min,
        })),
        Words: list(shape.words, empty, (one) => ({ Value: one.value, Says: one.says })),
        Of: shape.of === null ? null : wireShape(shape.of, empty),
        Noun: shape.noun,
        Says: shape.says,
        Fields: list(shape.fields, empty, (one) => ({
            Key: one.key,
            Shape: wireShape(one.shape, empty),
            Presence: one.presence,
            Default: one.default,
            Says: one.says,
            Role: one.role,
            Group: one.group,
        })),
        Groups: list(shape.groups, empty, (one) => ({
            ID: one.id,
            Says: one.says,
            Arms: one.arms,
        })),
        Rules: list(shape.rules, empty, (one) => ({ ID: one.id, At: one.at })),
    };
}

export function typed(shape: Shape): string {
    switch (shape.form) {
        case 'list': {
            return `list of ${shape.of === null ? '' : typed(shape.of)}`;
        }
        case 'map': {
            return `map of ${shape.of === null ? '' : typed(shape.of)}`;
        }
        case 'object': {
            return shape.noun;
        }
        case 'yes-or-no': {
            return 'yes or no';
        }
        default: {
            return shape.form;
        }
    }
}

export function joined(path: string, key: string): string {
    return path === '' ? key : `${path}.${key}`;
}
