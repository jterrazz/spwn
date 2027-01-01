import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Kind } from '../domain/kind.ts';
import { Name } from '../domain/name.ts';
import type { Sources } from './gateway/gateways.ts';
import { apart } from './listing.ts';
import { all, entriesOf, sourced, textOf } from './reading.ts';
import type { Unread } from './reading.ts';

// value: the file of every entry of one kind, of every source, by the name the Library lists it under: what a reader
// of a whole kind asks instead of one read for each name.
// invariant: each source is opened once, so a copy costs its two looks of git whatever it holds. The folder beside
// an entry is not read here: `entryOf` reads one entry whole.
export async function textsOf(
    sources: Sources,
    context: Context,
    kind: Kind,
    unread: Unread,
): Promise<ReadonlyMap<string, Uint8Array>> {
    const texts = new Map<string, Uint8Array>();
    for (const one of await all(sources, context, unread)) {
        const held = await apart(one, unread, async () => {
            const [entries] = await entriesOf(context, one.tree, sources);
            const read: (readonly [string, Uint8Array])[] = [];
            for (const entry of entries.filter(
                (each) => each.kind === kind && each.unread !== true,
            )) {
                const name = new Name(sourced(one.name), entry.base).toString();
                read.push([name, await textOf(context, one.tree, entry, name)]);
            }
            return read;
        });
        for (const [name, raw] of held ?? []) {
            texts.set(name, raw);
        }
    }
    return texts;
}
