import { kept } from '../../../../kernel/record/record.ts';
import type { Store } from '../../../../kernel/record/record.ts';
import type { Described } from '../../../../kernel/schema/schema.ts';
import type { Step } from '../../../memory/contract/memory.ts';
import { owed as owes } from '../../contract/migrations.ts';

// invariant: the steps are numbered from 1 with no gap, and every kept store is named by a step with the print of
// its shape now: a kept store no step names, or whose shape moved since the last step that names it, is refused.
// A store filled again by the program owes no step, since a reset empties it. The print of a shape is handed in, since
// a domain hashes nothing itself.
export function owed(
    stores: readonly Store[],
    chain: readonly Step[],
    print: (document: Described) => string,
): void {
    const last = new Map<string, string>();
    for (const [at, step] of chain.entries()) {
        if (step.number !== at + 1) {
            throw owes.of(`step ${String(step.number)} is not numbered ${String(at + 1)}`);
        }
        for (const [store, printed] of Object.entries(step.shapes)) {
            last.set(store, printed);
        }
    }
    for (const store of stores) {
        if (store.keeping !== kept) {
            continue;
        }
        const now = print(store.document);
        const named = last.get(store.name);
        if (named === undefined) {
            throw owes.of(`${store.name}: kept, and no step names it; its shape prints ${now}`);
        }
        if (named !== now) {
            throw owes.of(
                `${store.name}: its shape prints ${now}, and the last step that names it says ${named}`,
            );
        }
    }
}
