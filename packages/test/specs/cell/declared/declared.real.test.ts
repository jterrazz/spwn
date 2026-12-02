import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

import { real } from '../../../cell/src/index.ts';

// invariant: a test that declares tier R runs inside a cell of its own: its first process is the init, its folders
// are taken from the cell on a real file system, and the user it declares is there.
real.describe('declared', { on: ['linux'], users: [{ name: 'alice' }] }, (cell) => {
    test('a declared test runs in a cell of its own, under the init', () => {
        // Given - the cell's first process, and a folder taken from the cell
        const first = readFileSync('/proc/1/comm', 'utf8');
        const folder = cell.folder('held');

        // Then - the init stands first, the folder is the cell's own, and alice is known
        expect(first).toBe('init\n');
        expect(basename(folder)).toMatch(/^held-/u);
        expect(Bun.spawnSync(['id', '-un', 'alice']).stdout.toString()).toBe('alice\n');
    });

    test('a second declared test of the same file runs in a cell of its own too', () => {
        // Given - a folder taken from the cell, and what the folder it stands in holds
        const folder = cell.folder('probe');
        const held = readdirSync(dirname(folder)).toSorted();

        // Then - nothing of the first test's cell is there: only the homes of the declared users and this folder
        expect(held).toStrictEqual(['home', basename(folder)].toSorted());
    });
});
