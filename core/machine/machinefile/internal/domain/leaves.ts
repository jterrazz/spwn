import { keys, marshalMap } from '../../../../kernel/call/json.ts';
import type { Given } from '../../contract/documents.ts';

// value: what a chain resolves to, each key by its document and the file that gave it, and the names of the keys it
// resolves leaf by leaf.
export type Chain = ReadonlyMap<string, Given>;
export type Names = ReadonlySet<string>;

// invariant: a key read by its leaves (`leafed`) takes each leaf from the nearest file that writes it: the file's own
// leaves over those the chain below it resolved, each leaf on its own, so a file that writes one leaf keeps every
// other one the chain gave. Any other key, one the chain below gives nothing, or a document of either side that is no
// map, is the file's own whole.
export function byLeaves(leafed: Names, below: Chain, key: string, own: string): string {
    const under = leafed.has(key) ? below.get(key) : undefined;
    const inherited = under === undefined ? undefined : keys(under.document);
    const written = keys(own);
    if (inherited === undefined || written === undefined) {
        return own;
    }
    const merged = new Map(inherited.map((one) => [one.key, one.raw] as const));
    for (const one of written) {
        merged.set(one.key, one.raw);
    }
    return marshalMap(merged);
}
