import { dropped } from './fault.ts';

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
