import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { thisMac } from '@spwn/core/extension';
import type { Context, Extension, Machine as Handle } from '@spwn/core/extension';
import { macos, settled, ubuntu } from '@spwn/test/double';
import type { SystemDefinition } from '@spwn/test/double';

import { configuration } from '../../../contract/storage.ts';
import { Disk, nearlyFull, plan } from '../../../internal/application/disk.ts';
import type { Bound } from '../../../internal/application/gateway/bound.ts';
import { Images } from '../__setup__/images.adapter.ts';
import { context, said } from '../__setup__/said.ts';
import {
    bootable,
    cached,
    definitions,
    elsewhere,
    full,
    homeOf,
    mute,
    npm,
    xcode,
} from '../__setup__/systems.ts';

const configured: Extension = {
    configuration,
    name: 'storage',
    summary: 'How storage runs on this host.',
};

// value: a bound that never passes, and one that has passed already, whatever was answered.
const open: Bound = (asked: Context) => [asked, () => false];
const passed: Bound = (asked: Context) => [asked, () => true];

// value: the usage a machine answers through the use case, with the host keeping one image of 2 MB.
async function shown(machine: Handle, bound: Bound): Promise<unknown> {
    const images = new Images({ folders: { '.spwn/images': [2 * 1024 * 1024] } });
    return await said(new Disk({ bound, images }).usage(context, machine));
}

// value: a machine named dev, of the extension's configuration, on a system of that definition.
function devOn(definition: SystemDefinition): Machine {
    return newMachine('dev', configured).on(bootable(definition));
}

const read = {
    free: 24_839,
    images: 2,
    machine: 'dev',
    rebuilt: [{ goes: 'npm cache', plugin: 'npm', size: 3 }],
    unread: [{ folder: xcode, why: 'unreadable' }],
    used: 4748,
};

describe('show', () => {
    afterEach(settled);

    test('testTheCachesOfTheHomeAreSizedByTheirWholePathOnEachSystem: the disk df reads, the home asked once, each cache sized by its whole path', async () => {
        // Given - a machine of each system whose home keeps an npm cache and Xcode's derived data it cannot read
        const machines = definitions.map((definition) => ({
            dev: devOn(cached(definition)),
            home: homeOf(definition),
        }));

        // When - each is read
        const answered: unknown[] = [];
        for (const { dev } of machines) {
            answered.push(await shown(dev, open));
        }

        // Then - one cache is a row, the other is named unread, and each was sized from the home named once
        expect(answered).toStrictEqual(machines.map(() => read));
        expect(machines.map(({ dev }) => dev.ran)).toStrictEqual(
            machines.map(({ home }) => [
                'df -Pk /',
                'printenv HOME',
                `du -skPx ${home}/${xcode}`,
                `du -skPx ${home}/${npm}`,
            ]),
        );
    });

    test('testACommandThatStartsElsewhereThanTheHomeSizesTheSameCaches: the caches are sized from the home the machine named', async () => {
        // Given - a machine of each system whose commands start at the root
        const started = definitions.map((definition) => elsewhere(cached(definition)));
        const machines = started.map((definition) => devOn(definition));

        // When - each is read
        const answered: unknown[] = [];
        for (const dev of machines) {
            answered.push(await shown(dev, open));
        }

        // Then - the same caches are sized
        expect(answered).toStrictEqual(machines.map(() => read));
    });

    test('testAHomeThatCannotBeReadFailsTheReadAndSizesNoCache: no home named, the read fails in its own words and sizes nothing', async () => {
        // Given - a machine with no printenv
        const dev = devOn(mute(cached(ubuntu)));

        // When - it is read
        const answered = await shown(dev, open);

        // Then - the read fails on the home, and no cache was sized
        expect(answered).toBe(
            'storage.unreadable: dev: the home: ubuntu-24.04 has no printenv: a step runs a program the system has',
        );
        expect(dev.ran.filter((line) => line.startsWith('du '))).toStrictEqual([]);
    });

    test('a home asked of a machine that answers a failing exit is unread, and no cache is sized', async () => {
        // Given - a machine whose disk is read and whose printenv names a home but fails
        const dev = newMachine('dev', configured)
            .answer(
                'Filesystem     1024-blocks      Used Available Capacity Mounted on\n/dev/vda1         30298176   4862140  25436036      17% /\n',
                0,
                'df',
                '-Pk',
                '/',
            )
            .answer('/home/admin\n', 1, 'printenv', 'HOME');

        // When - it is read
        const answered = await shown(dev, open);

        // Then - the read fails on the exit, and no cache was sized
        expect(answered).toBe('storage.unreadable: dev: `printenv HOME` answered exit 1');
        expect(dev.ran).toStrictEqual(['df -Pk /', 'printenv HOME']);
    });

    test('testACacheSizedPastTheBoundIsNamedTooSlow: a du not answered within the bound is too slow, never sized nor absent', async () => {
        // Given - a macOS machine whose caches are sized past the bound
        const dev = devOn(cached(macos));

        // When - it is read
        const answered = await shown(dev, passed);

        // Then - both caches are named too slow, and the read answers
        expect(answered).toStrictEqual({
            ...read,
            rebuilt: [],
            unread: [
                { folder: xcode, why: 'too-slow' },
                { folder: npm, why: 'too-slow' },
            ],
        });
    });

    test('testTheKeyAndTheCheckReadTheSameDisk: the key plans one step under what is wanted free, and the check finds a disk under a tenth free', async () => {
        // Given - a machine whose disk of 10 GiB has 740 MB free
        const tight = devOn(full(ubuntu));

        // When - the key is planned for 2,000 and 500 MB free, and the check read at a tenth and a twentieth
        const planned = await plan(context, tight, { free: 2000 });
        const enough = await plan(context, tight, { free: 500 });
        const found = await nearlyFull(context, tight);
        const relaxed = await nearlyFull(context, tight.configure('nearly-full', '5'));

        // Then - one step frees the caches, none when there is enough, and the check says the command that repairs it
        expect(planned.map((step) => step.does())).toStrictEqual([
            'free the caches of dev: 740 MB free, 2000 wanted',
        ]);
        expect(enough).toStrictEqual([]);
        expect(found).toStrictEqual([
            {
                repair: 'run `storage free --on dev`',
                says: 'dev is nearly full: 740 MB free of 10240',
            },
        ]);
        expect(relaxed).toStrictEqual([]);
    });

    test('the check of a nearly full This Mac repairs by a free whose folder the owner types', async () => {
        // Given - This Mac, whose disk of 10 GiB has 740 MB free
        const tight = newMachine(thisMac, configured).on(bootable(full(ubuntu)));

        // When - the check is read
        const found = await nearlyFull(context, tight);

        // Then - its repair names the home's .cache, which a yes alone never empties there
        expect(found.map((one) => one.repair)).toStrictEqual([
            'run `storage free --folder .cache`',
        ]);
    });
});
