import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';
import { existsSync, mkdirSync, renameSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { laid, sums } from '../../../__tests__/storage/homes.ts';
import {
    cachesHome,
    lock,
    neighbours,
    npmFolder,
    shellOf,
    unlocked,
    xcodeFolder,
} from '../../../__tests__/storage/shell.adapter.ts';
import { rebuilt } from '../../../contract/acts.ts';
import { storage } from '../../../extension.ts';

function on(home: string, name = 'dev', disk?: string): Machine {
    return newMachine(name, storage(), 'linux').on(shellOf(home, disk));
}

async function freed(home: string, ...words: readonly string[]): Promise<readonly unknown[]> {
    return await on(home).command('storage', 'free', '--on', 'dev', '--yes', ...words);
}

function there(home: string): readonly string[] {
    return rebuilt.filter((folder) => existsSync(join(home, folder)));
}

function kept(home: string): readonly string[] {
    return neighbours.filter((file) => existsSync(join(home, file)));
}

// value: each folder of the table, first, middle and last, with the folder in it that cannot be emptied.
const locked = [
    [xcodeFolder, `${xcodeFolder}/App`],
    [npmFolder, npmFolder],
    ['.cache', '.cache/tool'],
] as const;

afterEach(unlocked);

describe('clear', () => {
    afterEach(settled);

    test('a free empties the three folders of the home and leaves the files beside them', async () => {
        // Given - a home that keeps the three caches, each beside a file of the owner
        const home = cachesHome();

        // When - it is freed
        const said = await freed(home);

        // Then - the space is said, the three are gone, and every neighbour is there
        expect(said).toStrictEqual([0, '{"machine":"dev","free":5120}\n', '']);
        expect([there(home), kept(home)]).toStrictEqual([[], neighbours]);
    });

    test('a free that cannot empty the first, the middle or the last folder fails, names it, and says no space', async () => {
        // Given - three homes, each with one folder of the table its user cannot empty
        const homes = locked.map(([folder, inside]) => {
            const home = cachesHome();
            lock(home, inside);
            return { folder, home };
        });

        // When - each is freed
        const said: unknown[] = [];
        for (const { home } of homes) {
            said.push([await freed(home), there(home), kept(home)]);
        }

        // Then - each names the folder left and the two gone, keeps that one alone, and every neighbour
        expect(said).toStrictEqual(
            homes.map(({ folder, home }) => {
                const gone = rebuilt.filter((one) => one !== folder).map((one) => `${home}/${one}`);
                const left = `storage.not-freed: dev: not cleared whole: ${home}/${folder} (exit 1); gone: ${gone.join(', ')}`;
                return [[1, '', left], [folder], neighbours];
            }),
        );
    });

    test('a folder behind a link, or that is one, is left with everything the link leads to', async () => {
        // Given - a home whose .npm and .cache are links to folders outside it
        const home = cachesHome();
        const outside = laid({ keep: 'mine' });
        renameSync(join(home, '.npm'), join(outside, 'npm'));
        renameSync(join(home, '.cache'), join(outside, 'cache'));
        symlinkSync(join(outside, 'npm'), join(home, '.npm'));
        symlinkSync(join(outside, 'cache'), join(home, '.cache'));
        const before = sums(outside);

        // When - it is freed
        const [exit, , refused] = await freed(home);

        // Then - both are left by name, and nothing outside the home changed
        expect([exit, refused]).toStrictEqual([
            1,
            `storage.not-freed: dev: not cleared whole: ${home}/${npmFolder} (a link stands there), ${home}/.cache (a link stands there); gone: ${home}/${xcodeFolder}`,
        ]);
        expect(sums(outside)).toStrictEqual(before);
    });

    test('a folder typed is the one folder emptied, as the question names it', async () => {
        // Given - a home that keeps the three caches
        const home = cachesHome();

        // When - it is asked with .cache typed and no yes, then with the yes
        const asked = await on(home).command(
            'storage',
            'free',
            '--on',
            'dev',
            '--folder',
            '.cache',
        );
        const said = await freed(home, '--folder', '.cache');

        // Then - the question names .cache alone, and it alone went
        expect(asked[2]).toContain('needed: everything in .cache of the home,');
        expect([said[0], there(home)]).toStrictEqual([0, [xcodeFolder, npmFolder]]);
    });

    test('a home that keeps none of them is freed of nothing and refused nothing', async () => {
        // Given - a home with a file of the owner alone
        const home = laid({ mine: 'mine' });
        mkdirSync(join(home, '.npm'));

        // When - it is freed
        const [exit] = await freed(home);

        // Then - it ends well, and the home is as it was
        expect([
            exit,
            existsSync(join(home, 'mine')),
            existsSync(join(home, '.npm')),
        ]).toStrictEqual([0, true, true]);
    });

    test('a folder that was never there is not said gone', async () => {
        // Given - a home with npm's cache and .cache alone, the second one locked
        const home = laid({ '.cache/tool/a': 'a', '.npm/_cacache/index': 'index' });
        lock(home, '.cache/tool');

        // When - it is freed
        const said = await freed(home);

        // Then - npm's cache alone is said gone
        expect(said[2]).toBe(
            `storage.not-freed: dev: not cleared whole: ${home}/.cache (exit 1); gone: ${home}/${npmFolder}`,
        );
    });

    test('a disk that cannot be read once the folders went is said so, with what went', async () => {
        // Given - a home whose machine no longer says what its disk holds
        const home = cachesHome();

        // When - it is freed
        const [exit, answer, refused] = await on(home, 'dev', '').command(
            'storage',
            'free',
            '--on',
            'dev',
            '--yes',
        );

        // Then - no space is said, and each folder that went is named
        expect([exit, answer, there(home)]).toStrictEqual([1, '', []]);
        expect(refused).toContain(`storage.unreadable: dev: gone: ${home}/${xcodeFolder}, `);
        expect(refused).toContain('the space free after is not known');
    });
});
