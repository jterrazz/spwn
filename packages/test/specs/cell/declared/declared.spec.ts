import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

import { integration } from '../cell.specification.ts';

// invariant: a test of a cell specification runs inside a cell the router entered for it alone: its first process is
// the init, its folders are taken from the cell on a real file system, and the user it declares is there.
describe('declared', () => {
    test('a declared test runs in a cell of its own, under the init', async () => {
        // Given - the cell's first process, and a folder taken from the cell
        const result = await integration.call(({ cell }) => ({
            first: readFileSync('/proc/1/comm', 'utf8'),
            held: basename(cell.folder('held')).startsWith('held-'),
            user: Bun.spawnSync(['id', '-un', 'alice']).stdout.toString(),
        }));

        // Then - the init stands first, the folder is the cell's own, and alice is known
        expect(result.value).toStrictEqual({ first: 'init\n', held: true, user: 'alice\n' });
    });

    test('a second declared test of the same file runs in a cell of its own too', async () => {
        // Given - a folder taken from the cell, and what the folder it stands in holds
        const result = await integration.call(({ cell }) => {
            const folder = cell.folder('probe');
            return {
                folder: basename(folder),
                held: readdirSync(dirname(folder)).toSorted(),
                run: basename(process.env.TMPDIR ?? ''),
            };
        });

        // Then - nothing of the first test's cell is there: only the homes of the declared users, this folder and the run's own
        expect(result.value.held).toStrictEqual(
            ['home', result.value.folder, result.value.run].toSorted(),
        );
    });

    test('a second chain in one cell is refused, since the router enters one cell per test', async () => {
        // Given - a chain that ended, then a second chain in the same test
        await integration.call(() => 'first');
        const second = await integration
            .call(() => 'second')
            .then(
                () => 'started',
                (error: unknown) => (error instanceof Error ? error.message : String(error)),
            );

        // Then - the second is refused with its sentence
        expect(second).toBe(
            'refused: a second chain in one cell: the router enters one cell per test, and each test starts one chain',
        );
    });
});
