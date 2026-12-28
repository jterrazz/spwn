import { newMachine } from '@spwn/core/engine/extensiontest';
import { mountedIn, mountsUnread } from '@spwn/core/extension';
import { settled } from '@spwn/test/double';
import { breaksTold, mountedAt, readingMounts, systemDisk, untold } from '@spwn/test/mounted';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { laid } from '../../../__tests__/storage/homes.ts';
import { context } from '../../../__tests__/storage/said.ts';
import { alone, shellOf, unlocked } from '../../../__tests__/storage/shell.adapter.ts';
import { storage } from '../../../extension.ts';
import { free } from '../../../internal/application/free.ts';
import { clearing, clearingUnused } from '../../../internal/domain/clearing.ts';

// value: the list with a mount in the folder, and the one with a mount beside it alone.
function inside(cache: string): string {
    return systemDisk + mountedAt(join(cache, 'mnt'));
}

function beside(cache: string): string {
    return systemDisk + mountedAt(`${cache}d`);
}

// value: how a clearing of `.cache` ends in a home of that name, with that list of mounts in place of the system's,
// and whether the folder is still whole.
function cleared(name: string, list: (cache: string) => string): readonly [number, boolean] {
    const home = join(laid({}), name);
    const cache = join(home, '.cache');
    mkdirSync(join(cache, 'mnt'), { recursive: true });
    const lines = join(laid({}), 'mounts');
    writeFileSync(lines, list(cache));
    const command = clearing(home, '.cache').map((word) => readingMounts(word, lines));
    const { exit } = shellOf(home).boot().run(command);
    return [exit, existsSync(join(cache, 'mnt'))];
}

const names = ['plain', 'a space', 'a\ttab', String.raw`back\slash`, 'new\nline', 'end\n'];

// value: whether the list cannot say a path of that home, which is a doubt.
const untellable = (name: string): boolean => !breaksTold && name.includes('\n');

afterEach(unlocked);

describe('mounted', () => {
    afterEach(settled);

    test('a cleanup refused for a mount says the way out, since a later one is refused too', async () => {
        // Given - a machine whose .cache holds something mounted
        const dev = newMachine('dev', storage(), 'linux')
            .answer('/home/me\n', 0, 'printenv', 'HOME')
            .answer('', mountedIn, ...clearing('/home/me', '.cache'));

        // When - it is freed
        const refused = await free(context, dev, { folder: '.cache' }).catch(
            (error: unknown) => error,
        );

        // Then - it says to empty it by hand, or to ask for less space in the file
        expect(refused).toMatchObject({
            repair: 'try emptying by hand the folder with something mounted in it, which Spwn never does, and lowering `storage` in a Machinefile that asks for its space, or check each folder it names on the machine, then run it again',
        });
    });

    test('a folder with a mount in it is left whole, whatever letters its home is written with', () => {
        // Given - a list with a mount in the folder, then one with a mount beside it alone
        const lists = [inside, beside] as const;

        // Then - each home keeps its folder under the first, and is cleared under the second
        expect(names.map((name) => cleared(name, lists[0]))).toStrictEqual(
            names.map((name) => [untellable(name) ? mountsUnread : mountedIn, true]),
        );
        expect(names.map((name) => cleared(name, lists[1]))).toStrictEqual(
            names.map((name) => (untellable(name) ? [mountsUnread, true] : [0, false])),
        );
    });

    test('a plain file at the name of a cache folder goes, whatever is mounted elsewhere', () => {
        // Given - a home whose .cache is a file
        const home = laid({ '.cache': 'a' });

        // When - it is freed
        const { exit } = shellOf(home).boot().run(clearing(home, '.cache'));

        // Then - it is gone
        expect([exit, existsSync(join(home, '.cache'))]).toStrictEqual([0, false]);
    });

    test('something mounted while a night looks who uses the folder leaves it whole', () => {
        // Given - a home whose .cache gets a mount as the look at the programs begins
        const home = laid({ '.cache/mnt/a': 'a' });
        const lines = join(laid({}), 'mounts');
        writeFileSync(lines, systemDisk);
        const mount = mountedAt(join(home, '.cache/mnt')).trim();
        const look = 'used=$(look)';
        const command = clearingUnused(home, '.cache').map((word) =>
            readingMounts(word, lines).replace(
                look,
                () => `echo '${mount}' >> '${lines}'; ${look}`,
            ),
        );

        // When - the night empties it
        const { exit } = shellOf(home, undefined, alone()).boot().run(command);

        // Then - it is left for the mount, whole
        expect([exit, existsSync(join(home, '.cache/mnt/a'))]).toStrictEqual([mountedIn, true]);
    });

    test('a list of mounts that is empty, cut or not understood leaves the folder whole', () => {
        // Given - three lists that do not tell what is mounted
        const lists = untold;

        // Then - the folder is left whole under each
        expect(lists.map((list) => cleared('plain', () => list))).toStrictEqual(
            lists.map(() => [mountsUnread, true]),
        );
    });

    test('a home that is no whole path, and a folder of no table, are refused by the command itself', () => {
        // Given - a home with a cache, and words no call hands
        const home = laid({ '.cache/a': 'a', 'mine/a': 'mine' });
        const words = [
            ['', '.cache'],
            ['home', '.cache'],
            [`${home}/mine/..`, '.cache'],
            [home, 'mine'],
            [home, '../mine'],
            [home, ''],
            [home, '.cache/../mine'],
        ] as const;

        // When - each is run
        const ends = words.map(
            ([at, folder]) => shellOf(home).boot().run(clearing(at, folder)).exit,
        );

        // Then - none ran, and every file is there
        expect(ends).toStrictEqual(words.map(() => 6));
        expect([
            existsSync(join(home, '.cache/a')),
            existsSync(join(home, 'mine/a')),
        ]).toStrictEqual([true, true]);
    });
});
