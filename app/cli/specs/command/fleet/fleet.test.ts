import { describe, expect, test } from 'vitest';

import { present } from '../../../presentation/presenter/presenters.ts';

// value: what a view draws of a fleet: the columns of its one table and the text of each cell, or what it drew instead.
function drawnFleet(document: unknown): unknown {
    const view = present('machines.list', document);
    const [table] = view?.blocks ?? [];
    if (view?.blocks.length !== 1 || table?.kind !== 'table') {
        return view;
    }
    return { columns: table.columns, rows: table.rows.map((row) => row.map((one) => one.text)) };
}

describe('fleet', () => {
    // invariant: a machine shown with why no act reaches it is drawn with that reason in a column of its own, never
    // left out; a fleet with no such machine is drawn as before, its name and its state.
    test('testAMachineNoActReachesIsDrawnWithItsReason', () => {
        // Given - a fleet every act reaches, and one where a machine's name is one Spwn Next does not take
        const why = 'its name is not one Spwn Next takes';
        const drawn = [
            drawnFleet({ machines: [{ name: 'dev', state: 'running' }] }),
            drawnFleet({
                machines: [
                    { name: 'Lab', refused: why, state: 'stopped' },
                    { name: 'dev', state: 'running' },
                ],
                refused: true,
            }),
        ];

        // Then - the reason has a column of its own, empty for a machine every act reaches
        expect(drawn).toStrictEqual([
            { columns: ['name', 'state'], rows: [['dev', 'running']] },
            {
                columns: ['name', 'state', 'note'],
                rows: [
                    ['Lab', 'stopped', why],
                    ['dev', 'running', ''],
                ],
            },
        ]);
    });
});
