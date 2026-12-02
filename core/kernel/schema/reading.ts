import { Fault } from './fault.ts';
import type { Words } from './fault.ts';
import type { Node } from './node.ts';
import { Refusal } from './refusal.ts';
import { Refusals } from './refusals.ts';
import type { Hint } from './shape.ts';

export interface Occasion {
    readonly file: string;
    readonly see: string;
    readonly head: string;
    readonly retired: readonly Hint[];
    readonly words?: undefined | Words;
}

// value: one reading of one file: whom its refusals name, the page they send to, the key the root holds beside its
// description, the retired keys, the document's own words, and every refusal so far.
export class Reading {
    readonly file: string;
    readonly see: string;
    readonly head: string;
    readonly retired: readonly Hint[];
    readonly words: undefined | Words;
    readonly refusals: Refusal[];

    constructor(given: Occasion) {
        this.file = given.file;
        this.see = given.see;
        this.head = given.head;
        this.retired = given.retired;
        this.words = given.words;
        this.refusals = [];
    }

    refuse(at: Node | null, path: string, rule: string, says: string): void {
        this.refused(at, new Fault({ path, rule }), says, '');
    }

    // invariant: a document that keeps its own words for a refusal is asked first; its sentence replaces the
    // reading's, and the nearest name is still said after it.
    refused(at: Node | null, fault: Fault, says: string, nearest: string): void {
        const asked = at === null ? fault : fault.written(at.text);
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
