import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { rebuilt } from '../../../contract/acts.ts';
import { storage } from '../../../extension.ts';
import { plan } from '../../../internal/application/disk.ts';
import { mac } from '../__setup__/homes.ts';
import { context } from '../__setup__/said.ts';
import {
    cachesHome,
    lock,
    npmFolder,
    shellOf,
    unlocked,
    xcodeFolder,
} from '../__setup__/shell.adapter.ts';

function on(home: string, name = 'dev'): Machine {
    return newMachine(name, storage(), 'linux').on(shellOf(home));
}

function there(home: string): readonly string[] {
    return rebuilt.filter((folder) => existsSync(join(home, folder)));
}

afterEach(unlocked);

describe('planned', () => {
    afterEach(settled);

    test('the steps of a Machinefile name each folder by its whole path, and what they run is what a free runs', async () => {
        // Given - a machine with less free than its file declares
        const home = cachesHome();
        const dev = on(home);

        // When - the key is planned, then a free is run on it
        const steps = await plan(context, dev, { free: 9000 });
        await dev.command('storage', 'free', '--on', 'dev', '--yes');

        // Then - one step a folder, each naming its path, that an apply repeats it, and what .cache is shared by
        const does = steps.map((step) => step.does());
        const again =
            'every apply, a scheduled one too, does it again while under 9000 MB is free, but a scheduled one leaves a folder a program is using; exit 4 says something is mounted in it, so nothing went: empty it by hand, or lower `storage` in the file; exit 7 says a program came in meanwhile, so its files are whole in `.spwn-emptying-…` beside it';
        expect(does).toStrictEqual([
            `empty ${home}/${xcodeFolder}; ${again}`,
            `empty ${home}/${npmFolder}; ${again}`,
            `empty ${home}/.cache, which every program of the user shares; ${again}`,
        ]);
        expect(dev.ran.filter((line) => line.startsWith('sh '))).toStrictEqual(
            steps.map((step) => step.run().join(' ')),
        );
    });

    test('a step whose folder cannot be emptied ends badly, so an apply stops there', async () => {
        // Given - a home whose first folder cannot be emptied, and the step that empties it
        const home = cachesHome();
        lock(home, `${xcodeFolder}/App`);
        const dev = on(home);
        const [first] = await plan(context, dev, { free: 9000 });

        // When - the step is run
        const ran = await dev.run(context, ...(first?.run() ?? []));

        // Then - it says so by its exit, and the folder is there
        expect([ran.exit, there(home)]).toStrictEqual([1, [...rebuilt]]);
    });

    test('on This Mac the plan empties .cache alone, the one folder a free empties there', async () => {
        // Given - This Mac with less free than its file declares
        const home = cachesHome();

        // When - the key is planned
        const steps = await plan(context, on(home, mac), { free: 9000 });

        // Then - one step, on .cache
        expect(steps.map((step) => step.run().slice(-2))).toStrictEqual([[home, '.cache']]);
    });
});
