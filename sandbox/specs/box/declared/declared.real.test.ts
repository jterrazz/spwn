import { readdirSync, readFileSync } from 'node:fs';

import { real } from '../../../src/index.ts';

// invariant: a test that declares tier R runs inside a box of its own: its first process is the init, its folders
// are taken from the box on a real file system, and the user it declares is there.
real.describe('declared', { on: ['linux'], users: [{ name: 'alice' }] }, (box) => {
    test('a declared test runs in a box of its own, under the init', () => {
        // Given - the box's first process, and a folder taken from the box
        const first = readFileSync('/proc/1/comm', 'utf8');
        const folder = box.folder('held');

        // Then - the init stands first, the folder is under the box's /tmp, and alice is known
        expect(first).toBe('init\n');
        expect(folder.startsWith('/tmp/held-')).toBe(true);
        expect(Bun.spawnSync(['id', '-un', 'alice']).stdout.toString()).toBe('alice\n');
    });

    test('a second declared test of the same file runs in a box of its own too', () => {
        // Given - the folders the box's /tmp holds
        const held = readdirSync('/tmp');

        // Then - nothing of the first test's box is there, only the homes of the declared users
        expect(held).toStrictEqual(['home']);
    });
});
