import { print } from './generate.ts';
import { mapping, sequence } from './node.ts';
import type { Node } from './node.ts';
import type { Property } from './properties.ts';
import { Reading } from './reading.ts';
import { treeKept } from './tree.ts';

type Swap = (written: string) => string;

// value: what a written value of the property is swapped for, another word of its list or the other yes-or-no, and
// the words that say it; nothing when the property holds neither.
function swap(property: Property): readonly [Swap, string] | undefined {
    if (property.type === 'yes or no' || property.type === 'list of yes or no') {
        return [
            (written) => ({ false: 'true', true: 'false' })[written] ?? '',
            'for the other of `true` and `false`',
        ];
    }
    const { words } = property;
    if (words.length > 1) {
        return [
            (written) => words[(words.indexOf(written) + 1) % words.length] ?? '',
            `for the next word of \`${words.join('`, `')}\``,
        ];
    }
    return undefined;
}

function swapped(node: Node, other: Swap): void {
    if (node.form === sequence) {
        for (const item of node.items) {
            swapped(item, other);
        }
    } else if (node.form !== mapping) {
        node.text = other(node.text);
    }
}

function cut(node: Node, keys: readonly string[], other: Swap | undefined): number {
    if (node.form === sequence) {
        return node.items.reduce((found: number, item) => found + cut(item, keys, other), 0);
    }
    if (node.form !== mapping) {
        return 0;
    }
    let found = 0;
    for (const [i, key] of node.keys.entries()) {
        const held = node.items[i];
        if (key.text !== keys[0] || held === undefined) {
            continue;
        }
        if (keys.length > 1) {
            found += cut(held, keys.slice(1), other);
        } else if (other === undefined) {
            node.keys.splice(i, 1);
            node.items.splice(i, 1);
            return found + 1;
        } else {
            swapped(held, other);
            found++;
        }
    }
    return found;
}

// value: the document with a path of keys taken out of every place it is written, each list on the way opened, or,
// with a swap, every value written there swapped; and how many places held it. It is read by the reading every
// document is read by, and printed again.
function mutated(document: string, path: string, other?: Swap): readonly [string, number] {
    const root = treeKept(document, new Reading({ file: '', head: '', retired: [], see: '' }));
    if (root === null) {
        return ['', 0];
    }
    const found = cut(root, path.split('.'), other);
    return [print(root), found];
}

// invariant: a case proves the effect of a property only when its run on the fake systems bites: green on the case's
// document, red once the property is taken out of every place the document writes it, and red again once each word
// or yes-or-no it writes there is swapped for another. A run that stays green under one of them proves nothing. Every
// fault is answered at once.
export function bites(
    property: Property,
    document: string,
    run: (document: string) => string,
): string[] {
    const own = run(document);
    if (own !== '') {
        return [`its run is red on its own document: ${own}`];
    }
    const [taken, removed] = mutated(document, property.path);
    if (removed === 0) {
        return [`its document does not write \`${property.path}\``];
    }
    const faults: string[] = [];
    if (run(taken) === '') {
        faults.push(`its run stays green without \`${property.path}\`: claimed, not exercised`);
    }
    const swapping = swap(property);
    if (swapping === undefined) {
        return faults;
    }
    const [other, said] = swapping;
    if (run(mutated(document, property.path, other)[0]) === '') {
        faults.push(
            `its run stays green with each value at \`${property.path}\` swapped ${said}: claimed, not exercised`,
        );
    }
    return faults;
}
