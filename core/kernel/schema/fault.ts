const indexed = /\[\d+\]/gu;

export function dropped(path: string): string {
    return path.replaceAll(indexed, '');
}

// value: what one refusal is about, as a document that keeps its own words for it reads it: the rule, the path, the
// text written there, and for a key group or a closed list what was written and what could be; `words` is every word
// of the closed list a `no-word` refusal names.
export class Fault {
    readonly rule: string;
    readonly path: string;
    readonly text: string;
    readonly has: readonly string[];
    readonly arms: readonly string[];
    readonly words: readonly string[];

    constructor(
        given: Partial<Omit<Fault, 'item' | 'property' | 'written'>> & { readonly rule: string },
    ) {
        this.rule = given.rule;
        this.path = given.path ?? '';
        this.text = given.text ?? '';
        this.has = given.has ?? [];
        this.arms = given.arms ?? [];
        this.words = given.words ?? [];
    }

    // value: the same fault with the text written at its place.
    written(written: string): Fault {
        return new Fault({
            arms: this.arms,
            has: this.has,
            path: this.path,
            rule: this.rule,
            text: written,
            words: this.words,
        });
    }

    // value: the property the fault is at, the indexes of the lists dropped.
    property(): string {
        return dropped(this.path);
    }

    // value: the place, counted from 1, of the last list item on the path; 0 when the path opens no list.
    item(): number {
        const found = this.path.match(indexed) ?? [];
        const last = found.at(-1);
        return last === undefined ? 0 : Number(last.slice(1, -1)) + 1;
    }
}

export type Words = (fault: Fault) => string;
