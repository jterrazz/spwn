import { alike, holdsAlready, wanted } from './change.ts';
import type { Change } from './change.ts';
import { given } from './entries.ts';
import { added, removed } from './items.ts';
import { mapping } from './node.ts';
import type { Node } from './node.ts';
import { habit } from './outline.ts';
import type { Held } from './outline.ts';
import { ByHandError, edited, placesOf } from './places.ts';
import type { Edit } from './places.ts';
import { Reading } from './reading.ts';
import { tree } from './tree.ts';

export type { Change } from './change.ts';

const mark = '\u{FEFF}';

// value: the text changed, or the text itself when it already says so; or why not: it does not read (`invalid`), or it
// is safe only in the hands of a person (`by-hand`), with the line to look at, counted from 1.
export type Amended =
    | { readonly kind: 'amended'; readonly text: string }
    | {
          readonly kind: 'refused';
          readonly line: number;
          readonly refusal: 'by-hand' | 'invalid';
          readonly says: string;
      };

function editsOf(held: Held, change: Change): Edit[] {
    if (change.does === 'add') {
        return added(held, change);
    }
    return change.does === 'drop' ? removed(held, change) : given(held, change);
}

function readOf(raw: string): { readonly reading: Reading; readonly root: Node | null } {
    const reading = new Reading({ file: '', head: '', see: '' });
    const root = tree(raw, reading);
    return { reading, root };
}

function changed(raw: string, root: Node, change: Change): string {
    if (root.form !== mapping) {
        throw new ByHandError(root.line, `it holds ${root.is()}, not a map of keys`);
    }
    if (holdsAlready(root, change)) {
        return raw;
    }
    const lead = raw.startsWith(mark) ? mark : '';
    const places = placesOf(raw.slice(lead.length));
    const edits = editsOf({ indent: habit(places, root), places, root }, change);
    const made = lead + edited(places, edits);
    const again = readOf(made);
    if (
        again.reading.count > 0 ||
        again.root === null ||
        !alike(again.root, wanted(root, change))
    ) {
        const [key] = root.key(('within' in change ? change.within : undefined) ?? change.key);
        throw new ByHandError(key?.line ?? root.line, 'changed, it would not read as expected');
    }
    return made;
}

// invariant: a document is changed by its lines and never printed again: every character outside the place meant is the
// one a person wrote. The new text is read by the same reader and compared with the values expected; anything else than
// equal is refused, so a text is right or is not given.
export function amend(raw: string, change: Change): Amended {
    if (!raw.isWellFormed()) {
        const says = 'it holds half a character';
        return { kind: 'refused', line: 1, refusal: 'invalid', says };
    }
    const { reading, root } = readOf(raw);
    const [first] = reading.refusals;
    if (first !== undefined || root === null) {
        const { line, says } = first ?? { line: 1, says: 'it does not read' };
        return { kind: 'refused', line, refusal: 'invalid', says };
    }
    try {
        return { kind: 'amended', text: changed(raw, root, change) };
    } catch (error) {
        if (!(error instanceof ByHandError)) {
            throw error;
        }
        return { kind: 'refused', line: error.line, refusal: 'by-hand', says: error.message };
    }
}
