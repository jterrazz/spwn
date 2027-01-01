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

    // invariant: a machine another made says which, by the name its maker had, and that it is there no more; a fleet of
    // the owner's own machines is drawn as before.
    test('a machine another made says which one made it', () => {
        // Given - lab made by dev, which is there, and old by build, which is not
        const dev = { creation: 'dev@20261130T000000Z', id: 'dev', name: 'dev' };
        const build = {
            creation: 'build@20261130T000000Z',
            gone: true,
            id: 'build',
            name: 'Build',
        };
        const machines = [
            { name: 'dev', state: 'running' },
            { maker: dev, name: 'lab', state: 'stopped' },
            { maker: build, name: 'old', state: 'stopped' },
        ];

        // When - the fleet and one of them are drawn
        const shown = present('machines.show', { ...machines[2], id: 'old' });

        // Then - who made each has a column of its own, and a line of its own on the machine
        expect(drawnFleet({ machines })).toStrictEqual({
            columns: ['name', 'state', 'made by'],
            rows: [
                ['dev', 'running', ''],
                ['lab', 'stopped', 'dev'],
                ['old', 'stopped', 'Build, deleted'],
            ],
        });
        expect(JSON.stringify(shown)).toContain('Build, deleted');
        expect(JSON.stringify(shown)).not.toContain('20261130T000000Z');
    });

    // invariant: This Mac is drawn by the name its first run gave it, its kind said beside it, as the Overview says
    // it; a fleet whose This Mac has no name yet is drawn as before.
    test('the Mac itself is drawn by the name it was given, This Mac kept as its kind (F3)', () => {
        // Given - a fleet on a Mac named qaf-mini, with dev, and the same before it was named
        const named = drawnFleet({
            machines: [
                { kind: 'this-mac', name: 'This Mac', state: 'running', title: 'qaf-mini' },
                { name: 'dev', state: 'stopped' },
            ],
        });
        const unnamed = drawnFleet({
            machines: [{ kind: 'this-mac', name: 'This Mac', state: 'running' }],
        });

        // Then - the name it was given, then its kind; This Mac by its own name before it had one
        expect([named, unnamed]).toStrictEqual([
            {
                columns: ['name', 'kind', 'state'],
                rows: [
                    ['qaf-mini', 'This Mac', 'running'],
                    ['dev', 'Virtual machine', 'stopped'],
                ],
            },
            { columns: ['name', 'state'], rows: [['This Mac', 'running']] },
        ]);
    });

    // invariant: every act that answers one machine is drawn in the one form `machines start` is, so one stream never
    // carries a machine as text for one act and as JSON for the next.
    test.each([
        'machines.create',
        'machines.edit',
        'machines.restart',
        'machines.start',
        'machines.stop',
    ])('%s shows the name and state of the returned machine', (call) => {
        // Given - the command returned a stopped computer
        const document = { disk: 20, name: 'qa2', state: 'stopped' };

        // When - the terminal prepares its view
        const view = present(call, document);

        // Then - the computer is identified by name and its stopped state is marked
        expect(view).toStrictEqual({
            blocks: [
                {
                    kind: 'fields',
                    fields: [
                        { label: 'name', value: { mark: '', text: 'qa2', tone: 'strong' } },
                        { label: 'state', value: { mark: 'absent', text: 'stopped', tone: '' } },
                    ],
                },
            ],
        });
    });
});
