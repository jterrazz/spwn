import type { Refusal } from './refusal.ts';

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
