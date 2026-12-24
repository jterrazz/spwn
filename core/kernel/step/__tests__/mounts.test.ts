import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { mountedIn, mounts, mountsUnread } from '../mounts.ts';

const root = '/dev/disk3s1s1 on / (apfs, sealed, local, read-only, journaled)\n';

// value: how this computer says the device and the number of a folder, in place of the `stat` of a Mac on Linux.
const stat = process.platform === 'darwin' ? '/usr/bin/stat -L -f' : '/usr/bin/stat -L -c';

// value: how the reading of a Mac ends for a folder, with the list given in place of what `/sbin/mount` prints.
function read(folder: string, list: string): number {
    const script = mounts
        .replace('$(/usr/bin/uname -s 2> /dev/null)', () => 'Darwin')
        .replaceAll('/usr/bin/stat -L -f', () => stat)
        .replace('/sbin/mount', () => String.raw`printf '%s' "$LIST"`);
    return Bun.spawnSync(['/bin/sh', '-c', `${script}\nmounted "$1"`, 'sh', folder], {
        env: { LIST: list, PATH: '/usr/bin:/bin' },
    }).exitCode;
}

function at(place: string): string {
    return `${root}/dev/disk9s1 on ${place} (apfs, local, nodev, nosuid)\n`;
}

const mac = process.platform === 'darwin';

// value: a way to spell a folder, and the other path it gives from the one the folder was made with.
type Spelling = readonly [string, (made: string) => string];

// value: the ones that a disk of a Mac takes.
const ofAMac: readonly Spelling[] = [
    ['letters of another case', (made) => made.replace('Caf\u00E9', 'caf\u00E9')],
    ['an accent in two marks', (made) => made.replace('\u00E9', 'e\u0301')],
    ['the folder of the data disk before it', (made) => `/System/Volumes/Data${made}`],
];
const spellings: readonly Spelling[] = [
    ['a link above it', (made) => made.replace('/real/', '/link-above/')],
    ...(mac ? ofAMac : []),
];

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

    // invariant: a folder is told by what it is, never by its letters: the list may spell its path another way.
    test('a Mac tells a disk in a folder its list spells another way', () => {
        // Given - a folder with a disk in it, and a second path to that folder, which the list says
        const inner = join(folder, 'home');
        mkdirSync(join(inner, 'cache/disk'), { recursive: true });
        symlinkSync(inner, join(folder, 'other'));
        const listed = at(join(folder, 'other/cache/disk'));

        // Then - the disk is told in the folder and above it, and not in the folder beside it
        const beside = join(inner, 'beside');
        mkdirSync(beside);
        expect([join(inner, 'cache'), inner, beside].map((one) => read(one, listed))).toStrictEqual(
            [mountedIn, mountedIn, 0],
        );
    });

    test('a Mac that cannot say what a folder is takes nothing for free', () => {
        // Given - a `stat` that answers nothing
        const mute = mounts
            .replace('$(/usr/bin/uname -s 2> /dev/null)', () => 'Darwin')
            .replaceAll('/usr/bin/stat -L -f', () => 'false')
            .replace('/sbin/mount', () => String.raw`printf '%s' "$LIST"`);
        const ran = Bun.spawnSync(['/bin/sh', '-c', `${mute}\nmounted "$1"`, 'sh', folder], {
            env: { LIST: root, PATH: '/usr/bin:/bin' },
        });

        // Then - it is a doubt
        expect(ran.exitCode).toBe(mountsUnread);
    });

    test('what removes a tree takes it whole, a name that opens with a dash and a link itself included', () => {
        // Given - a folder, and a link to one that stays
        const kept = join(folder, 'kept');
        mkdirSync(join(folder, '-gone/deep'), { recursive: true });
        mkdirSync(kept);
        symlinkSync(kept, join(folder, 'link'));

        // When - both are removed from the folder that holds them
        const ran = Bun.spawnSync(
            ['/bin/sh', '-c', `${mounts}\nremoved -gone && removed link`, 'sh'],
            { cwd: folder, env: { PATH: '/usr/bin:/bin' } },
        );

        // Then - they went, and what the link led to is there
        const left = ['-gone', 'link', 'kept'].map((name) => existsSync(join(folder, name)));
        expect([ran.exitCode, ...left]).toStrictEqual([0, false, false, true]);
    });

    test('a list of a Mac that is empty or holds a line with no place is a doubt', () => {
        // Given - no list, and one with a line that says no place
        const lists = ['', `${root}something else\n`];

        // Then - neither is taken for nothing mounted
        expect(lists.map((list) => read(folder, list))).toStrictEqual(
            lists.map(() => mountsUnread),
        );
    });

    // invariant: `pwd -P` of a Mac keeps the spelling it was given, and `mount` says the one of the disk.
    test.each(spellings)('a disk is told in a folder asked by %s', (_does, spelt) => {
        // Given - a folder that holds a disk, the same by the other spelling, and the list by each
        const real = join(folder, 'real/Caf\u00E9');
        const asked = spelt(real);
        const link = join(folder, 'link-above');
        mkdirSync(join(real, 'disk'), { recursive: true });
        rmSync(link, { force: true });
        symlinkSync(join(folder, 'real'), link);
        const [listed, listedSo] = [at(`${real}/disk`), at(`${asked}/disk`)];

        // Then - the disk is told, and so it is with the two the other way round
        expect(asked).not.toBe(real);
        expect([read(asked, listed), read(real, listedSo)]).toStrictEqual([mountedIn, mountedIn]);
    });
});
