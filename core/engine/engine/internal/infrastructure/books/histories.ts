import type { Extension } from '../../../../../extension/extension.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { declare, open, refillable } from '../../../../../kernel/record/record.ts';
import type { Book, Shelf, Store } from '../../../../../kernel/record/record.ts';
import { history, historyKind } from '../../../contract/history.ts';
import type { Kept } from '../../../contract/history.ts';
import type { Histories } from '../../application/gateway/histories.ts';
import { historiesOf } from '../../application/stores.ts';

// invariant: a history is a refillable store `<part>.<history>`, keyed by the creation of each machine (plan amendment
// 206), read by its `History`'s line.
export function store(name: string, says: string): Store {
    return declare(name, refillable, history(says), (key) => key);
}

// value: the store of each history every part declares, beside the stores the memory already keeps.
export function historyStores(
    parts: readonly Extension[],
    taken: readonly Store[],
): readonly Store[] {
    const names = taken.map((one) => one.name);
    return historiesOf(parts, names).map((one) => store(one.name, one.says));
}

const encoder = new TextEncoder();

// value: a history as the memory writes it: its kind, then the last documents it keeps.
function written(documents: readonly string[]): Uint8Array {
    return encoder.encode(
        `{"kind":${JSON.stringify(historyKind)},"documents":${JSON.stringify(documents)}}`,
    );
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
        append: async (context: Context, at, document, keeps) => {
            await book(at.history).amend(context, at.machine, (current) => {
                const documents = [...(current?.documents ?? []), document];
                return written(documents.slice(Math.max(0, documents.length - keeps)));
            });
        },
        read: async (context: Context, at) => {
            const [kept] = await book(at.history).get(context, at.machine);
            return kept?.documents ?? [];
        },
    };
}
