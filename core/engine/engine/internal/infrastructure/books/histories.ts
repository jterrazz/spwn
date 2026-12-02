import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { declare, open, refillable } from '../../../../../kernel/record/record.ts';
import type { Book, Shelf, Store } from '../../../../../kernel/record/record.ts';
import { history, historyKind } from '../../../contract/history.ts';
import type { Kept } from '../../../contract/history.ts';
import type { Histories } from '../../application/gateway/histories.ts';

// invariant: a history is a store the program fills again by itself, so a reset empties it and its shape owes no
// step: the store is named `<part>.<history>`, keyed by machine, and read by the one line its `History` says.
export function store(name: string, says: string): Store {
    return declare(name, refillable, history(says));
}

// invariant: one history is opened on the shelf for each store, read by the description it was declared with; the
// document is added last and the oldest forgotten past keeps, in one step of the memory.
export function openHistories(stores: readonly Store[], shelf: Shelf): Histories {
    const opened = new Map<string, Book<Kept>>(
        stores.map((one) => [one.name, open(one, history(one.document.describe().says), shelf)]),
    );
    const book = (name: string): Book<Kept> => {
        const found = opened.get(name);
        if (found === undefined) {
            throw new TypeError(`the memory keeps no history ${name}`);
        }
        return found;
    };
    return {
        append: async (context: Context, name, machine, document, keeps) => {
            await book(name).amend(context, machine, (current) => {
                const documents = [...(current?.documents ?? []), document];
                const last = documents.slice(Math.max(0, documents.length - keeps));
                return new TextEncoder().encode(
                    `{"kind":${JSON.stringify(historyKind)},"documents":${JSON.stringify(last)}}`,
                );
            });
        },
        read: async (context: Context, name, machine) => {
            const [kept] = await book(name).get(context, machine);
            return kept?.documents ?? [];
        },
    };
}
