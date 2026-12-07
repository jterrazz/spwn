import type { Context } from '../confirmation/context.ts';
import type { Shelf, Store } from './record.ts';

// value: the creation of This Mac, which no record makes and no delete takes.
export const thisMacCreation = 'this-mac';

// invariant: a creation is `<id>@<when it was made>`, or This Mac's; a name or a bare id is none (amendment 206).
export function isCreation(word: string): boolean {
    return word === thisMacCreation || /^[a-z0-9][a-z0-9-]{0,62}@[0-9TZ]+$/u.test(word);
}

// invariant: a machine deleted has every row the stores keep about its creation deleted, each by its key, and no other
// row; a word that is no creation forgets nothing. It answers how many rows it deleted.
export async function forgotten(
    stores: readonly Store[],
    shelf: Shelf,
    context: Context,
    creation: string,
): Promise<number> {
    if (!isCreation(creation) || creation === thisMacCreation) {
        return 0;
    }
    let count = 0;
    for (const store of stores) {
        const { about } = store;
        if (about === undefined) {
            continue;
        }
        for (const row of await shelf.list(context, store.name)) {
            if (about(row.key) === creation) {
                await shelf.delete(context, store.name, row.key);
                count += 1;
            }
        }
    }
    return count;
}

// value: one forgetting of what a brick keeps about a creation of a machine; none forgets nothing.
export type Forget = ((context: Context, creation: string) => Promise<unknown>) | undefined;

// invariant: a creation is forgotten by each forgetting in turn, each tried whatever the others did; what could not be
// forgotten is thrown once, every cause named, for a delete to tell as a warning (plan amendment 206).
export function forgettingEach(
    each: readonly Forget[],
): (context: Context, creation: string) => Promise<void> {
    return async (context, creation) => {
        const causes: string[] = [];
        for (const forget of each) {
            await forget?.(context, creation).catch((error: unknown) => {
                causes.push(error instanceof Error ? error.message : String(error));
            });
        }
        if (causes.length > 0) {
            throw new Error(causes.join('; '));
        }
    };
}
