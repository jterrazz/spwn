import type { Context } from '../../../../kernel/confirmation/context.ts';
import { refillable } from '../../../../kernel/record/record.ts';
import type { Row, Shelf, Store } from '../../../../kernel/record/record.ts';

// value: the store a record set aside goes into, and what it keeps. No brick declares it, so no part reads it, an
// ordinary reset leaves it and a fresh start empties it.
export const asideStore = 'memory.aside';
export const asideWords = 'the records that could not be read, set aside as they were';

// value: one row of a store, as it is kept.
export type Kept = { readonly document: Uint8Array; readonly key: string };

// value: a store whose rows each stand alone, by its name, so one that cannot be read is set aside with no other
// touched; what one of its rows says is still to be taken back outside the memory: nothing when it owes nothing, or
// when the store never does; whether a row can be read, by the store's own description when it says none; what is lost
// with a row set aside; and, for a row that is never set aside, since the others lean on it, what is done instead.
export type Lasting = {
    readonly instead?: (key: string) => string | undefined;
    readonly loses?: string;
    readonly owes?: ((row: Kept) => string | undefined) | undefined;
    readonly reads?: (row: Kept) => boolean;
    readonly store: string;
};

// value: a record that cannot be read, `<store>/<key>`, and what takes it out of the way: itself set aside, a reset
// that fills its store again, what its store says is done instead, or nothing Spwn has.
export type Unread = {
    readonly instead?: string;
    readonly record: string;
    readonly way: 'aside' | 'instead' | 'none' | 'refilled';
};

// value: whether a row is read, by what its store says of it or else by the store's description.
export function readBy(store: Store | undefined, lasting: Lasting | undefined, row: Kept): boolean {
    if (lasting?.reads !== undefined) {
        return lasting.reads(row);
    }
    if (store === undefined) {
        return true;
    }
    try {
        const [, refusals] = store.document.judge(`${store.name}/${row.key}`, row.document);
        return refusals.length === 0;
    } catch {
        return false;
    }
}

function wayOf(store: Store, lasting: Lasting | undefined, key: string): Omit<Unread, 'record'> {
    if (lasting !== undefined) {
        const instead = lasting.instead?.(key);
        return instead === undefined ? { way: 'aside' } : { instead, way: 'instead' };
    }
    return { way: store.keeping === refillable ? 'refilled' : 'none' };
}

// invariant: every row of a store the program declares is judged as its brick reads it, and nothing is written; a row
// of no declared store is read by nothing, so it is no damage.
export function unread(
    rows: readonly Row[],
    stores: readonly Store[],
    lasting: readonly Lasting[],
): readonly Unread[] {
    return rows.flatMap((row) => {
        const store = stores.find((one) => one.name === row.store);
        const alone = lasting.find((one) => one.store === row.store);
        return store === undefined || readBy(store, alone, row)
            ? []
            : [{ record: `${row.store}/${row.key}`, ...wayOf(store, alone, row.key) }];
    });
}

// invariant: a record is set aside in one step, its bytes as they were, under a key no record set aside holds, and only
// while it is still the row that was judged: one written since stays where it is, and the answer is false.
export async function moved(
    context: Context,
    shelf: Shelf,
    store: string,
    row: Kept,
): Promise<boolean> {
    const held = await shelf.list(context, asideStore);
    const taken = new Set(held.map((one) => one.key));
    const name = `${store}/${row.key}`;
    let to = name;
    for (let again = 2; taken.has(to); again += 1) {
        to = `${name} (${String(again)})`;
    }
    let went = false;
    await shelf.rekey(context, [
        {
            into: asideStore,
            row: (key, document) => {
                const same = key === row.key && Buffer.from(document).equals(row.document);
                went ||= same;
                return [same ? to : key, document, same];
            },
            store,
        },
    ]);
    return went;
}
