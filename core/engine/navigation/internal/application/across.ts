import { named as cell, document, table } from '../../../../kernel/page/page.ts';
import type { Document } from '../../../../kernel/page/page.ts';
import { named } from '../domain/name.ts';
import type { Shown } from './shown.ts';

// value: the mark of a machine in the page of every machine the core writes.
const machineMark = 'machine';

// invariant: the page of every machine of a part that wrote none says nothing its part did not: one row per machine
// where the part is on, in the order they are listed, each opening the part's own page on that machine.
export function across(shown: Shown, machines: readonly string[]): Document {
    return document({
        blocks: [
            table({
                columns: ['Machine'],
                none: `No machine has ${shown.title} on.`,
                rows: machines.map((machine) => [
                    cell({ label: machine, mark: machineMark, opens: named(machine, shown.id) }),
                ]),
                title: shown.title,
            }),
        ],
        says: `${shown.title} on every machine`,
    });
}
