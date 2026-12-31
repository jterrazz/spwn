import { sequence } from './node.ts';
import type { Node } from './node.ts';
import { atEnd, ByHandError, closing, collectionAt, scalarAt, tokenAt } from './places.ts';
import type { Edit, Places } from './places.ts';

const usual = 4;

// value: a document about to change: its values, their places, and the spaces its lists stand behind.
export type Held = {
    readonly indent: string;
    readonly places: Places;
    readonly root: Node;
};

// value: the spaces a list of this document stands behind: those of its first list written one item a line.
export function habit(places: Places, root: Node): string {
    for (const held of root.items) {
        const at = held.form === sequence ? collectionAt(places, held) : undefined;
        const kind = at === undefined ? undefined : places.tokens[at]?.kind;
        if (kind === 'block-sequence-start' || kind === 'block-entry') {
            return ' '.repeat(held.column - 1);
        }
    }
    return ' '.repeat(root.column - 1 + usual);
}

// value: lines written after everything the document holds, the first a key of the document.
export function appended({ places, root }: Held, lines: readonly string[]): Edit[] {
    const at = collectionAt(places, root);
    if (at === undefined || places.tokens[at]?.kind !== 'block-mapping-start') {
        throw new ByHandError(root.line, 'its keys are not written one a line');
    }
    const [first = '', ...others] = lines;
    return [atEnd(places, [' '.repeat(root.column - 1) + first, ...others])];
}

// value: the place of the `:` after a key.
export function colonOf(places: Places, key: Node): number {
    const at = (scalarAt(places, key) ?? -2) + 1;
    if (places.tokens[at]?.kind !== 'value') {
        throw new ByHandError(key.line, 'its key is written in a shape Spwn does not change');
    }
    return at;
}

// value: the closing bracket of a collection written on one line.
export function oneLine(places: Places, opened: number, line: number): number {
    const closed = closing(places, opened);
    const [first, last] = [tokenAt(places, opened, line), tokenAt(places, closed, line)];
    if (first.start.line !== last.end.line) {
        throw new ByHandError(line, 'its brackets run over several lines');
    }
    return closed;
}
