type Said<V> = V extends string ? (string extends V ? true : false) : true;

type Free<T> = {
    [K in keyof T as K extends 'kind' | 'state' ? (Said<T[K]> extends true ? K : never) : K]: T[K];
};

// value: what a value of the page is made from: each field it holds is left to its zero when it is not given, but the
// ones named, which have none and are always given. The word that says its variant is never given.
export type Init<T, R extends keyof Free<T> = never> = Partial<Omit<Free<T>, R>> & Pick<Free<T>, R>;

function empty(held: unknown): boolean {
    if (Array.isArray(held)) {
        return held.length === 0;
    }
    if (typeof held === 'object' && held !== null) {
        return Object.keys(held).length === 0;
    }
    return held === '' || held === 0 || held === false;
}

function byBytes(one: string, other: string): number {
    return Buffer.compare(Buffer.from(one), Buffer.from(other));
}

function rank(key: string): number {
    if (key === 'kind') {
        return 0;
    }
    return key === 'state' ? 2 : 1;
}

// invariant: a value is written as Go writes the struct it replaces: its keys by their bytes, `kind` first and `state`
// last, nothing absent, and nothing empty for a key that says it is left out when empty.
export function wired<T extends object>(value: T, omitted: readonly string[] = []): T {
    const kept = Object.entries(value)
        .filter(([key, held]) => held !== undefined && !(omitted.includes(key) && empty(held)))
        .toSorted(([one], [other]) => rank(one) - rank(other) || byBytes(one, other));
    for (const key of Object.keys(value)) {
        Reflect.deleteProperty(value, key);
    }
    for (const [key, held] of kept) {
        Reflect.set(value, key, held);
    }
    return value;
}

// value: a map of texts as Go writes one: its keys sorted by their bytes.
export function sortedByKey(held: Readonly<Record<string, string>>): Record<string, string> {
    return Object.fromEntries(
        Object.entries(held).toSorted(([one], [other]) => byBytes(one, other)),
    );
}

// value: a list of words as a sentence says it: between brackets, one space between the words.
export function bracketed(words: readonly string[]): string {
    return `[${words.join(' ')}]`;
}

// value: a text as a sentence quotes it.
export function quoted(text: string): string {
    return JSON.stringify(text);
}

// value: the first refusal of a list of sentences, or nothing when there is none.
export function firstOf(sentences: readonly string[]): string {
    return sentences.find((said) => said !== '') ?? '';
}
