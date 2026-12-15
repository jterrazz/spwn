import { describe, expect, test } from 'vitest';

import { present } from '../../../presentation/presenter/presenters.ts';

// value: what a view draws of an import: each label with its text, then the columns and the text of each cell of its
// two tables, or what it drew instead.
function drawnImport(document: unknown): unknown {
    const view = present('plugins.import', document);
    const [fields, known, unsorted] = view?.blocks ?? [];
    if (
        view?.blocks.length !== 3 ||
        fields?.kind !== 'fields' ||
        known?.kind !== 'table' ||
        unsorted?.kind !== 'table'
    ) {
        return view;
    }
    return {
        fields: fields.fields.map((one) => [one.label, one.value.text]),
        known: {
            columns: known.columns,
            rows: known.rows.map((row) => row.map((one) => one.text)),
        },
        unsorted: {
            columns: unsorted.columns,
            rows: unsorted.rows.map((row) => row.map((one) => one.text)),
        },
    };
}

describe('imported', () => {
    // invariant: an import is drawn in one order: the machine, the two files, the managers read and those it lacks;
    // then each plugin the machine holds, one a plan brings by itself said so in a column of its own; then what is left
    // to sort, its version when the manager said one.
    test('an import is drawn as the machine and its two files, the plugins known, then what is left to sort', () => {
        // Given - an import that knew one plugin, one a plan brings, and left two rows to sort
        const drawn = drawnImport({
            absent: ['bun'],
            folder: '/home/me/spwn-import',
            files: ['/home/me/spwn-import/machinefile.yaml', '/home/me/spwn-import/to-sort.yaml'],
            machine: 'This Mac',
            managers: ['brew', 'mise'],
            plugins: [
                {
                    brought: false,
                    manager: 'brew',
                    packages: ['git', 'git-lfs'],
                    plugin: '@spwn/git',
                },
                { brought: true, manager: 'mise', packages: ['node'], plugin: '@spwn/node' },
            ],
            unsorted: [
                { manager: 'mise', package: 'python', version: '3.12.8, 3.13.1' },
                { manager: 'brew', package: 'htop' },
            ],
        });

        // Then - each field, each column and each cell
        expect(drawn).toStrictEqual({
            fields: [
                ['machine', 'This Mac'],
                ['draft', '/home/me/spwn-import/machinefile.yaml'],
                ['to sort', '/home/me/spwn-import/to-sort.yaml'],
                ['read', 'brew, mise'],
                ['absent', 'bun'],
            ],
            known: {
                columns: ['plugin', 'held by', 'as', ''],
                rows: [
                    ['@spwn/git', 'brew', 'git, git-lfs', ''],
                    ['@spwn/node', 'mise', 'node', 'brought by a plan, not in the draft'],
                ],
            },
            unsorted: {
                columns: ['to sort', 'held by', 'version'],
                rows: [
                    ['python', 'mise', '3.12.8, 3.13.1'],
                    ['htop', 'brew', ''],
                ],
            },
        });
    });

    // invariant: an import that knew no plugin and left nothing to sort is drawn whole all the same: its fields, and
    // both tables under their columns with no row.
    test('an import with no plugin known and nothing to sort keeps its fields and both tables, empty', () => {
        // Given - an import of a machine whose one manager holds nothing
        const drawn = drawnImport({
            absent: [],
            folder: '/home/me/out',
            files: ['/home/me/out/machinefile.yaml', '/home/me/out/to-sort.yaml'],
            machine: 'This Mac',
            managers: ['brew'],
            plugins: [],
            unsorted: [],
        });

        // Then - the fields, and no row under either table's columns
        expect(drawn).toStrictEqual({
            fields: [
                ['machine', 'This Mac'],
                ['draft', '/home/me/out/machinefile.yaml'],
                ['to sort', '/home/me/out/to-sort.yaml'],
                ['read', 'brew'],
                ['absent', ''],
            ],
            known: { columns: ['plugin', 'held by', 'as', ''], rows: [] },
            unsorted: { columns: ['to sort', 'held by', 'version'], rows: [] },
        });
    });
});
