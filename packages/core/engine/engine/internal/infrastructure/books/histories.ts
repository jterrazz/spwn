import type { History } from '../../../../../extension/concepts.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { thisMacCreation } from '../../../../../kernel/record/forgotten.ts';
import { declare, open, refillable } from '../../../../../kernel/record/record.ts';
import type { Book, Shelf, Store } from '../../../../../kernel/record/record.ts';
import type { Lasting } from '../../../../memory/composition.ts';
import { history } from '../../../contract/history.ts';
import type { Kept } from '../../../contract/history.ts';
import type { Histories } from '../../application/gateway/histories.ts';
import { historiesOf, paged, pageOf } from '../../application/stores.ts';
import { Pages, written } from './paged.ts';

// invariant: a history `<part>.<history>` refills, all but its last word, by each machine's creation.
export function store(name: string, says: string): Store {
    return declare(name, refillable, history(says), (key) => pageOf(key).machine);
}

// value: the store of each history every part declares, beside the stores the memory already keeps.
export function historyStores(
    parts: readonly Extension[],
    taken: readonly Store[],
): readonly Store[] {
    const names = taken.map((one) => one.name);
    return historiesOf(parts, names).map((one) => store(one.name, one.says));
}

// value: what a row says it owes when its record cannot be read: nothing proves that nothing is left to take back.
const unknown = 'what is left to take back could not be read';

// value: the words a key is said by: its machine alone, not the moment it was made.
function machineOf(key: string): string {
    return key === thisMacCreation ? thisMac : key.replace(/@.*$/u, '');
}

// value: what the last document of a record owes, or that the record cannot be read.
type Owed = { readonly owes: string | undefined; readonly reads: boolean };

function owedBy(kept: string, { description, owes }: History, document: Uint8Array): Owed {
    try {
        const [read, refusals] = history(description).kept(kept, document);
        if (read === undefined || refusals.length > 0) {
            return { owes: unknown, reads: false };
        }
        const last = read.documents.at(-1);
        return { owes: last === undefined ? undefined : owes?.(last), reads: true };
    } catch {
        return { owes: unknown, reads: false };
    }
}

// invariant: a history that keeps one document is the last word on something that stands: what a machine follows, what
// was applied to it, a share, a lid. An ordinary reset leaves it, and a fresh start asks it what is still owed. An
// empty record owes nothing; one that cannot be read may, so it is said by the name that drops it alone.
export function lastWords(parts: readonly Extension[]): readonly Lasting[] {
    return parts.flatMap((part) =>
        (part.histories ?? [])
            .filter((one) => one.keeps === 1)
            .map((one): Lasting => {
                const kept = `${part.name}.${one.name}`;
                const lasting = {
                    reads: ({ document }: { readonly document: Uint8Array }) =>
                        owedBy(kept, one, document).reads,
                    store: kept,
                };
                if (one.owes === undefined) {
                    return lasting;
                }
                return {
                    ...lasting,
                    owes: ({ document, key }) => {
                        const { owes, reads } = owedBy(kept, one, document);
                        const record = reads ? '' : ` (${kept}/${key})`;
                        return owes === undefined
                            ? owes
                            : `${part.name} on ${machineOf(key)}: ${owes}${record}`;
                    },
                };
            }),
    );
}

// invariant: one history is opened on the shelf for each store, read by the description it was declared with; the
// document is added last and the oldest forgotten past keeps, a short history whole and in one step of the memory.
export function openHistories(stores: readonly Store[], shelf: Shelf): Histories {
    const opened = new Map(
        stores.map((one) => {
            const book = open(one, history(one.document.describe().says), shelf);
            return [one.name, { book, pages: new Pages(book) }];
        }),
    );
    const at = (name: string): { readonly book: Book<Kept>; readonly pages: Pages } => {
        const found = opened.get(name);
        if (found === undefined) {
            throw new TypeError(`the memory keeps no history ${name}`);
        }
        return found;
    };
    return {
        append: async (context: Context, place, document, keeps) => {
            const { book, pages } = at(place.history);
            if (keeps > 2 * paged) {
                await pages.append(context, place.machine, document, keeps);
                return;
            }
            await book.amend(context, place.machine, (current) => {
                const documents = [...(current?.documents ?? []), document];
                return written(documents.slice(Math.max(0, documents.length - keeps)));
            });
        },
        read: async (context: Context, place, keeps) => {
            const { book, pages } = at(place.history);
            if (keeps > 2 * paged) {
                const documents = await pages.read(context, place.machine);
                return documents.slice(-keeps);
            }
            const [kept] = await book.get(context, place.machine);
            return kept?.documents ?? [];
        },
    };
}
