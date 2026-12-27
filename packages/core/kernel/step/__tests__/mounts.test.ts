import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { mountedIn, mounts, mountsUnread } from '../mounts.ts';

const root = '/dev/disk3s1s1 on / (apfs, sealed, local, read-only, journaled)\n';

// value: how this computer says the device and the number of a folder, in place of the `stat` of a Mac on Linux.
const stat = process.platform === 'darwin' ? '/usr/bin/stat -L -f' : '/usr/bin/stat -L -c';

// value: the script as a Mac runs it, with the list given in place of what `/sbin/mount` prints.
const onDarwin = mounts
    .replace('$(/usr/bin/uname -s 2> /dev/null)', () => 'Darwin')
    .replace('/sbin/mount', () => String.raw`printf '%s' "$LIST"`);

function ended(script: string, folder: string, list: string): number {
    return (
        Bun.spawnSync(['/bin/sh', '-c', script, 'sh', folder], {
            env: { LIST: list, PATH: '/usr/bin:/bin' },
        }).exitCode ?? -1
    );
}

// value: how the reading of a Mac ends for a folder, with the list given.
function read(folder: string, list: string): number {
    const script = onDarwin.replaceAll('/usr/bin/stat -L -f', () => stat);
    return ended(`${script}\nmounted "$1"`, folder, list);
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

    // value: a program of the proof's own, by its path in single quotes, for the folder's name holds spaces.
    const program = (name: string, body: string): string => {
        const path = join(folder, name);
        writeFileSync(path, `#!/bin/sh\n${body}\n`);
        chmodSync(path, 0o755);
        return `'${path}'`;
    };

    // value: how the removal of a folder ends on a system whose list says a disk at one place.
    const removal = (gone: string, place: string, system: string): number => {
        if (system === 'Darwin') {
            const script = onDarwin.replaceAll('/usr/bin/stat -L -f', () => stat);
            return ended(`${script}\nremoved "$1"`, gone, at(place));
        }
        const list = join(folder, 'mountinfo');
        const written = place.replaceAll(' ', String.raw`\040`);
        writeFileSync(
            list,
            `21 1 0:2 / / rw - ext4 a rw\n22 21 0:3 / ${written} rw - tmpfs b rw\n`,
        );
        const script = mounts
            .replace('$(/usr/bin/uname -s 2> /dev/null)', () => system)
            .replaceAll('/proc/self/mountinfo', () => `'${list}'`);
        return ended(`${script}\nremoved "$1"`, gone, '');
    };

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
        const mute = onDarwin.replaceAll('/usr/bin/stat -L -f', () => 'false');

        // Then - it is a doubt
        expect(ended(`${mute}\nmounted "$1"`, folder, root)).toBe(mountsUnread);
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

    // invariant: a disk mounted between the look and the removal is told by the removal itself.
    test.each(['Darwin', 'Linux'])(
        'what removes a tree empties no disk mounted at it or in it, on %s',
        (system) => {
            // Given - a folder with a file, and the list that says a disk at it, then in it
            const disk = join(folder, `disk-${system}`);
            mkdirSync(join(disk, 'in'), { recursive: true });
            writeFileSync(join(disk, 'x'), 'x');

            // When - it is removed under each list, then under one that says neither
            const ran = [disk, join(disk, 'in'), `${disk}s`].map((place) => [
                removal(disk, place, system),
                existsSync(join(disk, 'x')),
            ]);

            // Then - the first two are refused with everything kept, and the last takes it whole
            expect([...ran, existsSync(disk)]).toStrictEqual([
                [mountedIn, true],
                [mountedIn, true],
                [0, false],
                false,
            ]);
        },
    );

    test('what removes a tree tells its tool to stay on the disk it began on, and ends badly when that tool cannot', () => {
        // Given - a folder, and a `find` that knows no way to stay on one disk
        const disk = join(folder, 'one-disk');
        mkdirSync(disk);
        writeFileSync(join(disk, 'x'), 'x');
        const old = program(
            'old-find',
            'for one; do [ "$one" != -xdev ] || exit 1; done; exec /usr/bin/find "$@"',
        );
        const script = mounts.replace('/usr/bin/find', () => old);

        // When - it is removed with that tool
        const ran = Bun.spawnSync(['/bin/sh', '-c', `${script}\nremoved "$1"`, 'sh', disk], {
            env: { PATH: '/usr/bin:/bin' },
        });

        // Then - it is refused, and nothing went
        expect([ran.exitCode === 0, existsSync(join(disk, 'x'))]).toStrictEqual([false, true]);
    });

    test('a Mac tells a folder of another disk than the one above it, though its list names no disk there', () => {
        // Given - a `stat` that says one disk for the folder and another for all the rest
        const other = program(
            'other-stat',
            'shift 3; for one; do case "$one" in (.) echo 2:7;; (*) echo 1:5;; esac; done',
        );
        const script = onDarwin.replaceAll('/usr/bin/stat', () => other);

        // Then - a disk is told there
        expect(ended(`${script}\nmounted "$1"`, folder, root)).toBe(mountedIn);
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
