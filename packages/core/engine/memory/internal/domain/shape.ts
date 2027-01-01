import { kept } from '../../../../kernel/record/record.ts';
import type { Store } from '../../../../kernel/record/record.ts';
import type { Described } from '../../../../kernel/schema/schema.ts';
import { unshaped } from '../../contract/memory.ts';

// value: the shape of the memory this build reads, the one shape there is before V1: every store the program keeps, by
// its name, with the print of its description. A memory made by this build carries the stamp of this table, and a
// memory of any other stamp is refused, so a change of a line here starts the owner's memory fresh.
export const shapes: ReadonlyMap<string, string> = new Map([
    ['device.addresses', 'e7f666180f3ebe75'],
    ['device.book', 'a4459e1519e5737f'],
    ['extensions.switches', '576b7bc137905e75'],
    ['findings.cleared', 'd2df2731e6c292f8'],
    ['findings.tried', '858df6d66f7bb583'],
    ['journal.lines', 'd40677b867f28e90'],
    ['journal.machines', '56f371f1c1b400c6'],
    ['machine.images', 'd768d673e94d0726'],
    ['machine.machines', 'dd1e8e1a77d75222'],
    ['machine.scopes', '83bcfaa0cf521563'],
    ['plugins.installs', '8b31b37f94ba31a9'],
    ['rules.switches', '10695ad0d0f76eb6'],
    ['rules.upkeep', '370e65c96d2d170c'],
    ['setting.levels', '187b2f975b5bede1'],
    ['setup.name', 'a745579dd5ffe8f3'],
    ['sources.followed', 'c25e26dd030c0365'],
    ['vault.book', '30f99555e48e447d'],
]);

// invariant: every kept store is named by the table with the print of its shape now: a kept store the table does not
// name, or whose shape moved from the print it names, is refused. A store filled again by the program is in no table,
// since a reset empties it. The print of a shape is handed in, since a domain hashes nothing itself.
export function owed(
    stores: readonly Store[],
    table: ReadonlyMap<string, string>,
    print: (document: Described) => string,
): void {
    for (const store of stores) {
        if (store.keeping !== kept) {
            continue;
        }
        const now = print(store.document);
        const named = table.get(store.name);
        if (named === undefined) {
            throw unshaped.of(
                `${store.name}: kept, and the shape of the memory does not name it; its shape prints ${now}`,
            );
        }
        if (named !== now) {
            throw unshaped.of(
                `${store.name}: its shape prints ${now}, and the shape of the memory says ${named}`,
            );
        }
    }
}
