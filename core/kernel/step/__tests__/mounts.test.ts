import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { mountedIn, mounts, mountsUnread } from '../mounts.ts';

const root = '/dev/disk3s1s1 on / (apfs, sealed, local, read-only, journaled)\n';

// value: how the reading of a Mac ends for a folder, with the list given in place of what `/sbin/mount` prints.
function read(folder: string, list: string): number {
    const script = mounts
        .replace('$(/usr/bin/uname -s 2> /dev/null)', () => 'Darwin')
        .replace('/sbin/mount', () => String.raw`printf '%s' "$LIST"`);
    return Bun.spawnSync(['/bin/sh', '-c', `${script}\nmounted "$1"`, 'sh', folder], {
        env: { LIST: list, PATH: '/usr/bin:/bin' },
    }).exitCode;
}

function at(place: string): string {
    return `${root}/dev/disk9s1 on ${place} (apfs, local, nodev, nosuid)\n`;
}

describe('mounts', () => {
    const made = mkdtempSync(join(tmpdir(), 'a (mount) on '));
    const folder = realpathSync(made);

    afterAll(() => {
        rmSync(folder, { force: true, recursive: true });
    });

    test('a Mac tells a disk at the folder or in it, and none whose place only holds its path or its name', () => {
        // Given - a disk at the folder, two in it, then one beside it, one below another place, and none
        const within = [folder, `${folder}/disk`, `${folder}/a (b)/c d`];
        const without = [`${folder}s`, `${folder} (old)`, `/Volumes/copy${folder}/disk`];

        // Then - the first are told, and the others are nothing in the folder
        expect(within.map((place) => read(folder, at(place)))).toStrictEqual(
            within.map(() => mountedIn),
        );
        expect(without.map((place) => read(folder, at(place)))).toStrictEqual(without.map(() => 0));
        expect(read(folder, root)).toBe(0);
    });

    test('a list of a Mac that is empty or holds a line with no place is a doubt', () => {
        // Given - no list, and one with a line that says no place
        const lists = ['', `${root}something else\n`];

        // Then - neither is taken for nothing mounted
        expect(lists.map((list) => read(folder, list))).toStrictEqual(
            lists.map(() => mountsUnread),
        );
    });
});
