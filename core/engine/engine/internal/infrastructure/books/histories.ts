import type { History } from '../../../../../extension/concepts.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { thisMacCreation } from '../../../../../kernel/record/forgotten.ts';
import { declare, open, refillable } from '../../../../../kernel/record/record.ts';
import type { Book, Shelf, Store } from '../../../../../kernel/record/record.ts';
import type { Lasting } from '../../../../memory/composition.ts';
import { history, historyKind } from '../../../contract/history.ts';
import type { Kept } from '../../../contract/history.ts';
import type { Histories } from '../../application/gateway/histories.ts';
import { historiesOf } from '../../application/stores.ts';

// invariant: a history `<part>.<history>` refills, but for its last word (`lastWords`), keyed by each machine's creation (plan amendment 206).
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
        const [read, , refusals] = history(description).parse(kept, document);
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
