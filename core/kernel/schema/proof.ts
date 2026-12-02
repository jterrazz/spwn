import { isMap, isScalar, isSeq, parseDocument } from 'yaml';

import type { Property } from './properties.ts';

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

function swapped(node: unknown, other: Swap): void {
    if (isSeq(node)) {
        for (const item of node.items) {
            swapped(item, other);
        }
    } else if (isScalar(node)) {
        node.value = other(String(node.value));
    }
}

function cut(node: unknown, keys: readonly string[], other: Swap | undefined): number {
    if (isSeq(node)) {
        return node.items.reduce((found: number, item) => found + cut(item, keys, other), 0);
    }
    if (!isMap(node)) {
        return 0;
    }
    let found = 0;
    for (const [i, pair] of node.items.entries()) {
        const key = isScalar(pair.key) ? String(pair.key.value) : '';
        if (key !== keys[0]) {
            continue;
        }
        if (keys.length > 1) {
            found += cut(pair.value, keys.slice(1), other);
        } else if (other === undefined) {
            node.items.splice(i, 1);
            return found + 1;
        } else {
            swapped(pair.value, other);
            found++;
        }
    }
    return found;
}

// value: the document with a path of keys taken out of every place it is written, each list on the way opened, or,
// with a swap, every value written there swapped; and how many places held it.
function mutated(document: string, path: string, other?: Swap): readonly [string, number] {
    const parsed = parseDocument(document, { schema: 'failsafe', uniqueKeys: false });
    if (parsed.errors.length > 0 || parsed.contents === null) {
        return ['', 0];
    }
    const found = cut(parsed.contents, path.split('.'), other);
    return [parsed.toString(), found];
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
