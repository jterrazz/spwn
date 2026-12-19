import type { Node } from './node.ts';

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

export function editDistance(left: string, right: string): number {
    return distance([...encoder.encode(left)], [...encoder.encode(right)]);
}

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
