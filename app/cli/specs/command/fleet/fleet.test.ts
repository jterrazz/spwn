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

    // invariant: every act that answers one machine is drawn in the one form `machines start` is, so one stream never
    // carries a machine as text for one act and as JSON for the next (plan amendment 138 (Q9)).
    test('every act that answers one machine is drawn as the start is', () => {
        // Given - the machine each act answers
        const document = { disk: 20, name: 'qa2', state: 'stopped' };
        const acts = [
            'machines.create',
            'machines.edit',
            'machines.restart',
            'machines.start',
            'machines.stop',
        ];

        // Then - each draws the same view
        expect(acts.map((call) => present(call, document))).toStrictEqual(
            acts.map(() => present('machines.start', document)),
        );
        expect(present('machines.start', document)).not.toBeUndefined();
    });
});
