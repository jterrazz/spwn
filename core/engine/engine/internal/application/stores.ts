import type { Extension } from '../../../../extension/extension.ts';
import type { Carry } from '../../../../kernel/record/record.ts';
import { refused } from '../../../host/host.ts';

// value: a history a part declares, as the memory keeps it: the name of its store and the one line it says.
export type Kept = { readonly name: string; readonly says: string };

// invariant: the histories every part declares, each kept in a store named `<part>.<history>`; a name the memory
// already keeps refuses the engine.
export function historiesOf(
    parts: readonly Extension[],
    taken: readonly string[],
): readonly Kept[] {
    const kept: Kept[] = [];
    for (const part of parts) {
        for (const history of part.histories ?? []) {
            const name = `${part.name}.${history.name}`;
            if ([...taken, ...kept.map((one) => one.name)].includes(name)) {
                throw refused.of(
                    `the history ${history.name} of ${part.name}: the memory already keeps a store ${name}`,
                );
            }
            kept.push({ name, says: history.description });
        }
    }
    return kept;
}

// value: how many documents one page of a long history holds: what a document added writes again, at most.
export const paged = 32;

// invariant: the first page is the row of the machine alone, as a short history is; the others sort after it.
export function pageKey(machine: string, page: number): string {
    return page === 0 ? machine : `${machine}~${String(page).padStart(8, '0')}`;
}

// value: the machine whose history a row holds, whatever page of it the row is, and the number of that page.
export function pageOf(key: string): { readonly machine: string; readonly page: number } {
    const page = /~\d{8}$/u.exec(key)?.[0] ?? '';
    return { machine: key.slice(0, key.length - page.length), page: Number(page.slice(1)) };
}

// value: the carry of a history: every page of the machine at from moves to to, each as it is.
export function pagesCarried(store: string): Carry {
    return (from, to) => ({
        row: (key, document) => {
            const { machine, page } = pageOf(key);
            return [pageKey(to, page), document, machine === from];
        },
        store,
    });
}
