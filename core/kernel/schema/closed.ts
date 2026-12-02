// value: one variant of a closed list: the word it writes under the key of its list, and the value it was read from.
export type Variant = { readonly value: unknown; readonly word: string };

// value: a closed list a document holds on the wire: the words of a named text, or the variants of a union, each by
// the word it writes under its key. A named text that takes any word is declared open, with no words.
export type Closed = {
    readonly key: string;
    readonly open: boolean;
    readonly type: string;
    readonly variants: readonly Variant[];
    readonly words: readonly string[];
};

// value: a named text of a closed list of words.
export function wordsOf(type: string, ...words: readonly string[]): Closed {
    return { key: '', open: false, type, variants: [], words };
}

// value: a named text that takes any word: nothing about its words is part of the wire.
export function openText(type: string): Closed {
    return { key: '', open: true, type, variants: [], words: [] };
}

function wordOf(value: unknown, key: string): string {
    let written: unknown;
    try {
        written = JSON.parse(JSON.stringify(value) ?? 'null');
    } catch {
        return '';
    }
    if (typeof written !== 'object' || written === null || !Object.hasOwn(written, key)) {
        return '';
    }
    const word: unknown = Object.entries(written).find(([name]) => name === key)?.[1];
    return typeof word === 'string' ? word : '';
}

// invariant: a variant's word is read from its own JSON, the value of the key it writes, so the list says what the
// wire says and no word is typed twice; a variant that writes no word under the key is refused when it is declared,
// and so are two variants that write one word.
export function variantsOf(type: string, key: string, ...variants: readonly unknown[]): Closed {
    const listed: Variant[] = [];
    for (const value of variants) {
        const word = wordOf(value, key);
        if (word === '') {
            throw new TypeError(
                `schema: a variant of ${type} writes no word under \`${key}\`: ${JSON.stringify(value) ?? ''}`,
            );
        }
        if (listed.some((one) => one.word === word)) {
            throw new TypeError(`schema: two variants of ${type} write the word \`${word}\``);
        }
        listed.push({ value, word });
    }
    return { key, open: false, type, variants: listed, words: [] };
}
