import type { Context } from '../confirmation/context.ts';
import type { Shelf, Store } from './record.ts';

// value: the creation of This Mac, which no record makes and no delete takes.
export const thisMacCreation = 'this-mac';

// invariant: a creation is `<id>@<when it was made>`, or This Mac's; a name or a bare id is none (amendment 206).
export function isCreation(word: string): boolean {
    return word === thisMacCreation || /^[a-z0-9][a-z0-9-]{0,62}@[0-9TZ]+$/u.test(word);
}

// value: one store whose documents name machines inside them, by the id of each, and what a row becomes once the
// machine of an id is deleted: the document it takes, null for none, or undefined for a row that names it not.
export type Unnamed = {
    readonly row: (key: string, document: Uint8Array, id: string) => null | Uint8Array | undefined;
    readonly store: string;
};

// value: what a rewrite throws to leave a row as it is, which the forgetting catches.
const left = new Error('the row names the machine no more');

// invariant: a row that names the id is rewritten through one amend, its document read again inside it, so a write
// that landed since the list is never lost; a row gone or naming it no more by then is left as it is.
async function rewritten(
    unnamed: Unnamed,
    shelf: Shelf,
    context: Context,
    at: { readonly id: string; readonly key: string },
): Promise<void> {
    await shelf
        .amend(context, unnamed.store, at.key, (current, found) => {
            const next = found ? unnamed.row(at.key, current, at.id) : undefined;
            if (next === undefined || next === null) {
                throw left;
            }
            return next;
        })
        .catch((error: unknown) => {
            if (error !== left) {
                throw error;
            }
        });
}

// value: one store whose documents name machines, as its forgetting is handed it: what a row becomes, the shelf it is
// kept on, and the machines of this Mac there now, by the words its documents name them by.
export type Naming = {
    readonly held: (context: Context) => Promise<readonly string[]>;
    readonly shelf: Shelf;
    readonly unnamed: Unnamed;
};

// invariant: a machine deleted has the id of its creation taken out of every document of a store that names machines
// inside them, each row as its store says: rewritten, deleted or left (FORGET-NAMED-DOCS). A word that is no creation,
// or This Mac's, forgets nothing; nor does a forget that finds a machine there again under the id, read as it starts,
// so a make that took the id back since the delete keeps what it was given. It answers how many rows it rewrote or
// deleted.
export async function unnamedIn(
    naming: Naming,
    context: Context,
    creation: string,
): Promise<number> {
    if (!isCreation(creation) || creation === thisMacCreation) {
        return 0;
    }
    const id = creation.slice(0, creation.indexOf('@'));
    const { shelf, unnamed } = naming;
    const there = await naming.held(context);
    if (there.includes(id)) {
        return 0;
    }
    let count = 0;
    for (const row of await shelf.list(context, unnamed.store)) {
        const next = unnamed.row(row.key, row.document, id);
        if (next === undefined) {
            continue;
        }
        await (next === null
            ? shelf.delete(context, unnamed.store, row.key)
            : rewritten(unnamed, shelf, context, { id, key: row.key }));
        count += 1;
    }
    return count;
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

// value: one forgetting of the rows a store keeps about a creation, answering how many went.
export type Counted = (context: Context, creation: string) => Promise<number>;

// invariant: the rows of a creation are forgotten by each counted forgetting in turn, as `forgettingEach` tries them,
// and the count is the sum of those that answered; what could not be forgotten is thrown, every cause named.
export function forgettingAll(each: readonly Counted[]): Counted {
    return async (context, creation) => {
        let count = 0;
        await forgettingEach(
            each.map((one) => async (asked: Context, word: string) => {
                count += await one(asked, word);
            }),
        )(context, creation);
        return count;
    };
}
