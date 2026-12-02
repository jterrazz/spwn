import type { Hint } from './shape.ts';

// value: what a place of a document holds, as a person would say it.
export const nothing = 0;
export const text = 1;
export const number = 2;
export const yesNo = 3;
export const sequence = 4;
export const mapping = 5;

export type Form =
    | typeof mapping
    | typeof nothing
    | typeof number
    | typeof sequence
    | typeof text
    | typeof yesNo;

const said = ['nothing', 'text', 'a number', 'a yes or no', 'a list', 'a map of keys'];

// value: one place of a document, with where it is written: a scalar and its text, a list and its items, or keys and
// their values, in the order of the file.
export class Node {
    form: Form;
    line: number;
    column: number;
    text: string;
    keys: Node[];
    items: Node[];

    constructor(form: Form, line: number, column: number, text = '') {
        this.form = form;
        this.line = line;
        this.column = column;
        this.text = text;
        this.keys = [];
        this.items = [];
    }

    is(): string {
        return said[this.form] ?? '';
    }

    // value: a key of a map and what it holds; both null when the map does not write the key.
    key(name: string): readonly [Node | null, Node | null] {
        if (this.form !== mapping) {
            return [null, null];
        }
        const at = this.keys.findIndex((one) => one.text === name);
        return at === -1 ? [null, null] : [this.keys[at] ?? null, this.items[at] ?? null];
    }

    // value: every place a path of keys reaches, each list on the way opened: `app.methods.cask` is the cask of every
    // method. The empty path is the document itself.
    at(path: string): Node[] {
        let reached: Node[] = [this];
        if (path === '') {
            return reached;
        }
        for (const name of path.split('.')) {
            reached = reached.flatMap((node) =>
                node.opened().flatMap((opened) => {
                    const [, held] = opened.key(name);
                    return held === null ? [] : [held];
                }),
            );
        }
        return reached;
    }

    opened(): Node[] {
        return this.form === sequence ? this.items : [this];
    }
}

const indexed = /\[\d+\]/gu;

function dropped(path: string): string {
    return path.replaceAll(indexed, '');
}

// value: one thing wrong in a document: where, under which rule, and the sentence a person reads, with the nearest
// name the document could have meant and the page that lists every key. `path` is the path of keys to what is
// refused, an item of a list by its index: `app.methods[0].cask`; `rule` the name of the proof it owes: `missing`,
// `unknown-key`, `rule.<id>`.
export class Refusal {
    readonly file: string;
    readonly line: number;
    readonly column: number;
    readonly path: string;
    readonly rule: string;
    readonly says: string;
    readonly nearest: string;
    readonly see: string;

    constructor(given: Omit<Refusal, 'error' | 'property'>) {
        this.file = given.file;
        this.line = given.line;
        this.column = given.column;
        this.path = given.path;
        this.rule = given.rule;
        this.says = given.says;
        this.nearest = given.nearest;
        this.see = given.see;
    }

    error(): string {
        return `${this.file}:${String(this.line)}:${String(this.column)}: ${this.says}`;
    }

    // value: the path of a refusal as the property it belongs to: the indexes of the lists dropped.
    property(): string {
        return dropped(this.path);
    }
}

// value: everything wrong in one document, in the order of the file.
// invariant: a reading answers every refusal of a file at once, never the first alone.
export class Refusals {
    readonly list: readonly Refusal[];

    constructor(list: readonly Refusal[]) {
        this.list = list;
    }

    get length(): number {
        return this.list.length;
    }

    error(): string {
        const all = this.list.map((one) => one.error());
        const see = this.list[0]?.see ?? '';
        return [...all, ...(see === '' ? [] : [`every key it reads: ${see}`])].join('\n');
    }

    // value: the sentences alone, each with its line and its column, as a golden pins them.
    sentences(): string[] {
        return this.list.map((one) => `${String(one.line)}:${String(one.column)}: ${one.says}`);
    }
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

    constructor(given: Partial<Omit<Fault, 'item' | 'property'>> & { readonly rule: string }) {
        this.rule = given.rule;
        this.path = given.path ?? '';
        this.text = given.text ?? '';
        this.has = given.has ?? [];
        this.arms = given.arms ?? [];
        this.words = given.words ?? [];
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

// value: one reading of one file: whom its refusals name, the page they send to, the key the root holds beside its
// description, the retired keys, the document's own words, and every refusal so far.
export class Reading {
    readonly file: string;
    readonly see: string;
    readonly head: string;
    readonly retired: readonly Hint[];
    readonly words: undefined | Words;
    readonly refusals: Refusal[];

    constructor(file: string, see: string, head: string, retired: readonly Hint[], words?: Words) {
        this.file = file;
        this.see = see;
        this.head = head;
        this.retired = retired;
        this.words = words;
        this.refusals = [];
    }

    refuse(at: Node | null, path: string, rule: string, says: string, nearest: string): void {
        this.refused(at, new Fault({ path, rule }), says, nearest);
    }

    // invariant: a document that keeps its own words for a refusal is asked first; its sentence replaces the
    // reading's, and the nearest name is still said after it.
    refused(at: Node | null, fault: Fault, says: string, nearest: string): void {
        const asked = at === null ? fault : new Fault({ ...fault, text: at.text });
        const own = this.words?.(asked) ?? '';
        const sentence =
            (own === '' ? says : own) + (nearest === '' ? '' : `; the nearest is \`${nearest}\``);
        this.refusals.push(
            new Refusal({
                column: at?.column ?? 1,
                file: this.file,
                line: at?.line ?? 1,
                nearest,
                path: fault.path,
                rule: fault.rule,
                says: sentence,
                see: this.see,
            }),
        );
    }

    sorted(): Refusals {
        return new Refusals(
            this.refusals.toSorted((a, b) =>
                a.line === b.line ? a.column - b.column : a.line - b.line,
            ),
        );
    }
}

export function subject(path: string): string {
    return path === '' ? 'it' : `\`${path}\``;
}

export function wrong(path: string, node: Node, wanted: string): string {
    return `${subject(path)} is ${node.is()}, where ${wanted} is expected`;
}

function distance(a: readonly number[], b: readonly number[]): number {
    const row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
        let previous = row[0] ?? 0;
        row[0] = i;
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            const next = Math.min((row[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, previous + cost);
            previous = row[j] ?? 0;
            row[j] = next;
        }
    }
    return row[b.length] ?? 0;
}

const encoder = new TextEncoder();

// value: the name of a list the one written could have meant: the closest by edits, when it is close enough to be a
// slip of the hand. Edits are counted on bytes, as the oracle counts them.
// invariant: a name whose length differs by the bound or more is never compared, since its distance is at least that
// difference: a long hostile key costs no more than a short one.
export function nearest(written: string, known: readonly string[]): string {
    const bytes = encoder.encode(written);
    let best = '';
    let least = Math.max(2, Math.trunc(bytes.length / 3)) + 1;
    for (const name of known) {
        const other = encoder.encode(name);
        if (Math.abs(other.length - bytes.length) < least) {
            const d = distance([...bytes], [...other]);
            if (d < least) {
                best = name;
                least = d;
            }
        }
    }
    return best;
}
