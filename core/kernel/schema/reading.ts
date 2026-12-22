import { Fault } from './fault.ts';
import type { Words } from './fault.ts';
import type { Node } from './node.ts';
import { Refusal } from './refusal.ts';
import { Refusals } from './refusals.ts';

export interface Occasion {
    readonly file: string;
    readonly see: string;
    readonly head: string;
    readonly words?: undefined | Words;
}

// value: how many refusals a reading lists: the oracle lists every one (`specs/port/divergences.md`, "The schema").
export const listed = 1000;

// value: whether one more refusal is past the bound: it is counted here, and nobody writes its sentence.
export function passed(reading: Reading): boolean {
    if (reading.refusals.length < listed) {
        return false;
    }
    reading.count++;
    return true;
}

// value: one reading of one file: whom its refusals name, the page they send to, the key the root holds beside its
// description, the document's own words, and every refusal so far.
export class Reading {
    readonly file: string;
    readonly see: string;
    readonly head: string;
    readonly words: undefined | Words;
    readonly refusals: Refusal[];
    count = 0;

    constructor(given: Occasion) {
        this.file = given.file;
        this.see = given.see;
        this.head = given.head;
        this.words = given.words;
        this.refusals = [];
    }

    refuse(at: Node | null, path: string, rule: string, says: string): void {
        this.refused(at, new Fault({ path, rule }), says, '');
    }

    // invariant: a document that keeps its own words for a refusal is asked first; its sentence replaces the
    // reading's, and the nearest name is still said after it.
    refused(at: Node | null, fault: Fault, says: string, nearest: string): void {
        if (passed(this)) {
            return;
        }
        this.count++;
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

    // invariant: past the bound a reading counts and no longer lists, and its last line says how many it left out:
    // a hostile file costs what its bytes cost, never a sentence for each of them.
    sorted(): Refusals {
        const list = this.refusals.toSorted((a, b) =>
            a.line === b.line ? a.column - b.column : a.line - b.line,
        );
        const last = list.at(-1);
        if (last === undefined || this.count <= listed) {
            return new Refusals(list);
        }
        const more = new Refusal({
            column: last.column,
            file: this.file,
            line: last.line,
            nearest: '',
            path: '',
            rule: 'more',
            says: `${String(this.count - listed)} more are refused and not listed: a reading lists the first ${String(listed)}`,
            see: this.see,
        });
        return new Refusals([...list, more]);
    }
}
