import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';
import { existsSync, mkdirSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { laid, mac, npmHome, npmNow, npmSettled, sums } from '../../../__tests__/storage/homes.ts';
import {
    alone,
    cachesHome,
    holding,
    npmFolder,
    released,
    shellOf,
    unlocked,
    xcodeFolder,
} from '../../../__tests__/storage/shell.adapter.ts';
import { storage } from '../../../extension.ts';

const rest = 'Keep everything else in the home, and stop nothing';

// value: the mark of what a plan was read from.
const seen: unknown = expect.stringMatching(/^[0-9a-f]{16}$/u);

function on(home: string, name = 'dev'): Machine {
    return newMachine(name, storage(), 'linux').on(shellOf(home, undefined, alone()));
}

// value: This Mac, whose home is reached through the door of its files.
function here(home: string): Machine {
    return on(home, mac).homed(home);
}

async function planned(machine: Machine, ...words: readonly string[]): Promise<unknown> {
    const [exit, said, refused] = await machine.command('storage', ...words, '--plan');
    return exit === 0 ? JSON.parse(said) : refused;
}

afterEach(async () => {
    await released();
    unlocked();
});

describe('foretold', () => {
    afterEach(settled);

    test('a free says each folder it empties with its size, changes nothing, and then empties those alone', async () => {
        // Given - a home that keeps the three caches
        const home = cachesHome();
        const before = sums(home);

        // When - its free is planned, then done
        const plan = await planned(on(home).hosted().homed(home), 'free', '--on', 'dev');
        const after = sums(home);
        await on(home).command('storage', 'free', '--on', 'dev', '--yes');

        // Then - the plan names the three and touched nothing, and the three alone went
        const paths = [xcodeFolder, npmFolder, '.cache'].map((folder) => join(home, folder));
        expect(plan).toStrictEqual({
            seen,
            steps: [...paths.map((path) => `Empty ${path} on dev: 1 MB`), rest],
            writes: paths,
        });
        expect(after).toStrictEqual(before);
        expect(paths.map((path) => existsSync(path))).toStrictEqual([false, false, false]);
        expect(Object.keys(sums(home))).toHaveLength(3);
    });

    test('a free says the folder it would leave, the one that is not there and the one a program is using', async () => {
        // Given - a home with no derived data, a link at npm's cache and a program in .cache
        const home = cachesHome();
        rmSync(join(home, 'Library/Developer/Xcode/DerivedData'), { recursive: true });
        renameSync(join(home, npmFolder), join(home, 'moved'));
        symlinkSync(join(home, 'moved'), join(home, npmFolder));
        holding(join(home, '.cache/tool/a'));

        // When - its free is planned
        const plan = await planned(on(home), 'free', '--on', 'dev');

        // Then - each is said, .cache alone is named as what changes, and with a link there it has no mark to go by
        expect(plan).toStrictEqual({
            steps: [
                `Find nothing to empty at ${home}/${xcodeFolder} on dev`,
                `Leave ${home}/${npmFolder} on dev: a link stands there, so the free fails`,
                `Empty ${home}/.cache on dev: 1 MB; sleep is using it`,
                rest,
            ],
            writes: [`${home}/.cache`],
        });
    });

    test('a free of This Mac that names no folder is refused by its plan too, with nothing looked at', async () => {
        // Given - This Mac
        const bare = on(cachesHome(), mac);

        // When - a free with no folder is planned
        const refused = await planned(bare, 'free');

        // Then - it is refused as the free is, and nothing ran
        expect(refused).toContain('storage.home-cache');
        expect(bare.ran).toStrictEqual([]);
    });

    test('an erase and a move say what goes, how much and where, and change nothing', async () => {
        // Given - a home whose npm folder its settings moved
        const home = laid(npmSettled(npmHome));
        const before = sums(home);

        // When - its erase, its move and the erase of a plugin that kept nothing are planned
        const plans = [
            await planned(here(home), 'erase', 'npm'),
            await planned(here(home), 'move', 'npm'),
            await planned(here(home), 'erase', 'bun'),
        ];

        // Then - each says its folders, and every file is as it was
        expect(plans).toStrictEqual([
            { seen, steps: [`Delete .npm in the home of ${mac}: 1 MB`, rest], writes: ['.npm'] },
            {
                seen,
                steps: [
                    `Copy .npm to ${npmNow} in the home of ${mac}: 1 MB`,
                    `Check each file at ${npmNow}, then delete .npm`,
                    rest,
                ],
                writes: [npmNow, '.npm'],
            },
            { seen, steps: [`Find nothing of bun in the home of ${mac}`, rest], writes: [] },
        ]);
        expect(sums(home)).toStrictEqual(before);
    });

    test('a size nothing measured is said so, never as nothing', async () => {
        // Given - a machine whose commands answer nothing, with a home that holds npm's folder
        const home = laid(npmHome);
        const mute = newMachine(mac, storage(), 'linux').homed(home);

        // When - its erase is planned
        const plan = await planned(mute, 'erase', 'npm');

        // Then - the folder is named with no size
        expect(plan).toStrictEqual({
            seen,
            steps: [`Delete .npm in the home of ${mac}: its size could not be measured`, rest],
            writes: ['.npm'],
        });
    });

    test('a move whose place was taken since its plan is refused, and its plan is then refused too', async () => {
        // Given - a move that was planned, and a folder made since at the place it goes to
        const home = laid(npmSettled(npmHome));
        await planned(here(home), 'move', 'npm');
        mkdirSync(join(home, npmNow), { recursive: true });
        const before = sums(home);

        // When - it is done, then planned again
        const done = await here(home).command('storage', 'move', 'npm', '--confirm', 'npm');
        const again = await planned(here(home), 'move', 'npm');

        // Then - both are refused by the same words, and every file is as it was
        expect([done[0], done[2] === again]).toStrictEqual([2, true]);
        expect(done[2]).toContain('storage.held');
        expect(sums(home)).toStrictEqual(before);
    });
});
