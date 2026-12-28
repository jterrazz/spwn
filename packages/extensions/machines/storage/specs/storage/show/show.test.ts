import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { thisMac } from '@spwn/core/extension';
import type { Context, Extension, Machine as Handle } from '@spwn/core/extension';
import { macos, settled, ubuntu } from '@spwn/test/double';
import type { SystemDefinition } from '@spwn/test/double';

import { unmadeMachine } from '../../../__tests__/storage/homes.ts';
import { Images } from '../../../__tests__/storage/images.adapter.ts';
import { context, said } from '../../../__tests__/storage/said.ts';
import {
    bootable,
    cached,
    definitions,
    elsewhere,
    full,
    homeOf,
    mute,
    npm,
    saying,
    xcode,
} from '../../../__tests__/storage/systems.ts';
import { configuration } from '../../../contract/storage.ts';
import { Disk, nearlyFull, plan } from '../../../internal/application/disk.ts';
import type { Bound } from '../../../internal/application/gateway/bound.ts';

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
    return newMachine('dev', configured, saying(definition)).on(bootable(definition));
}

const read = {
    free: 24_839,
    images: 2,
    machine: 'dev',
    rebuilt: [{ goes: 'npm cache', plugin: 'npm', size: 3 }],
    unread: [{ folder: xcode, why: 'unreadable' }],
    used: 4748,
};

// value: the volume each system's disk is read on: a Mac's is the volume its data is on, never its sealed root, and
// what the read says of it there.
type Held = { readonly free: number; readonly used: number; readonly volume?: string };

const volumes: Readonly<Record<string, readonly [string, Held]>> = {
    [macos.name]: ['/System/Volumes/Data', { free: 17_300, used: 12_288, volume: '/dev/disk3s5' }],
    [ubuntu.name]: ['/', { free: 24_839, used: 4748, volume: '/dev/root' }],
};

function volumeOf(definition: SystemDefinition): readonly [string, Held] {
    return volumes[definition.name] ?? ['', { free: 0, used: 0 }];
}

describe('show', () => {
    afterEach(settled);

    test('testTheCachesOfTheHomeAreSizedByTheirWholePathOnEachSystem: the disk df reads, the home asked once, each cache sized by its whole path', async () => {
        // Given - a machine of each system whose home keeps an npm cache and Xcode's derived data it cannot read
        const machines = definitions.map((definition) => ({
            dev: devOn(cached(definition)),
            home: homeOf(definition),
            volume: volumeOf(definition),
        }));

        // When - each is read
        const answered: unknown[] = [];
        for (const { dev } of machines) {
            answered.push(await shown(dev, open));
        }

        // Then - one cache is a row, the other is named unread, and each was sized from the home named once
        expect(answered).toStrictEqual(machines.map(({ volume }) => ({ ...read, ...volume[1] })));
        expect(machines.map(({ dev }) => dev.ran)).toStrictEqual(
            machines.map(({ home, volume }) => [
                `df -Pk ${volume[0]}`,
                'printenv HOME',
                `/usr/bin/du -skPx ${home}/${xcode}`,
                `/usr/bin/du -skPx ${home}/${npm}`,
                `/usr/bin/du -skPx ${home}/.cache`,
            ]),
        );
    });

    test("a Mac's disk is the volume its data is on: df reads /System/Volumes/Data, never the sealed root, for the read, the key and the check", async () => {
        // Given - a Mac whose sealed root holds 10 GB of 20 and whose data volume holds 19 GB of 20
        const sealed =
            'Filesystem     1024-blocks     Used Available Capacity  Mounted on\n/dev/disk3s1s1    20971520 10485760  10485760    50%    /\n';
        const data =
            'Filesystem     1024-blocks     Used Available Capacity  Mounted on\n/dev/disk3s5      20971520 19922944   1048576    95%    /System/Volumes/Data\n';
        const mac = (): Machine =>
            newMachine('dev', configured, 'macos')
                .answer(sealed, 0, 'df', '-Pk', '/')
                .answer(data, 0, 'df', '-Pk', '/System/Volumes/Data')
                .answer('/Users/admin\n', 0, 'printenv', 'HOME');

        // When - it is read, its key planned for 4,000 MB free, and its check read
        const shownThere = await shown(mac(), open);
        const planned = await plan(context, mac(), { free: 4000 });
        const found = await nearlyFull(context, mac());

        // Then - each reads the data volume: 19,456 MB used, 1,024 free, a step for each folder, and nearly full
        expect(shownThere).toMatchObject({ free: 1024, used: 19_456 });
        expect(planned.map((step) => step.run().at(-1))).toStrictEqual([xcode, npm, '.cache']);
        expect(found.map((one) => one.says)).toStrictEqual([
            'dev is nearly full: 1024 MB free of 20480',
        ]);
    });

    test('a machine whose facts name no system, or one neither Linux nor a Mac, is unreadable and nothing runs on it', async () => {
        // Given - one whose facts name no system though its uname says Linux, one whose facts name another
        const unnamed = newMachine('dev', configured).answer('Linux\n', 0, 'uname', '-s');
        const other = newMachine('dev', configured, 'freebsd');

        // When - each is read
        const said1 = await shown(unnamed, open);
        const said2 = await shown(other, open);

        // Then - both are unreadable in their own words, and nothing ran, uname nor df
        expect([said1, said2]).toStrictEqual([
            'storage.unreadable: dev: its facts name no system',
            'storage.unreadable: dev: no disk is known of the system freebsd',
        ]);
        expect([...unnamed.ran, ...other.ran]).toStrictEqual([]);
    });

    test('a machine not made yet is said unmade, whether its facts name a system or none, and its check names the make', async () => {
        // Given - two machines the engine asks nothing of, since neither is made: one whose record names no system
        const bare = unmadeMachine(configured, '');
        const named = unmadeMachine(configured, 'linux');

        // When - each is read, and its check
        const answers = [await shown(bare, open), await shown(named, open)];
        const found = [...(await nearlyFull(context, bare)), ...(await nearlyFull(context, named))];

        // Then - each is unmade, never unreadable, and nothing ran
        expect(answers).toStrictEqual([
            'storage.machine-unmade: dev',
            'storage.machine-unmade: dev',
        ]);
        expect(found.map((one) => one.says)).toStrictEqual([
            'dev is not made yet',
            'dev is not made yet',
        ]);
        expect(found[0]?.repair).toMatch(/`spwn(?:-next)? machines create dev`$/u);
        expect([...bare.ran, ...named.ran]).toStrictEqual([]);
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
        expect(answered).toStrictEqual(
            started.map((definition) => ({ ...read, ...volumeOf(definition)[1] })),
        );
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
        const dev = newMachine('dev', configured, 'linux')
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

        // Then - every cache is named too slow, and the read answers
        expect(answered).toStrictEqual({
            ...read,
            ...volumeOf(macos)[1],
            rebuilt: [],
            unread: [
                { folder: xcode, why: 'too-slow' },
                { folder: npm, why: 'too-slow' },
                { folder: '.cache', why: 'too-slow' },
            ],
        });
    });

    test('testTheKeyAndTheCheckReadTheSameDisk: the key plans a step for each folder under what is wanted free, and the check finds a disk under a tenth free', async () => {
        // Given - a machine whose disk of 10 GiB has 740 MB free
        const tight = devOn(full(ubuntu));

        // When - the key is planned for 2,000 and 500 MB free, and the check read at a tenth and a twentieth
        const planned = await plan(context, tight, { free: 2000 });
        const enough = await plan(context, tight, { free: 500 });
        const found = await nearlyFull(context, tight);
        const relaxed = await nearlyFull(context, tight.configure('nearly-full', '5'));

        // Then - one step a folder frees the caches, none when there is enough, and the check says the command that repairs it
        expect(planned.map((step) => step.run().at(-1))).toStrictEqual([xcode, npm, '.cache']);
        expect(enough).toStrictEqual([]);
        expect(found).toStrictEqual([
            {
                repair: 'run `spwn-next storage free --on dev`',
                says: 'dev is nearly full: 740 MB free of 10240',
            },
        ]);
        expect(relaxed).toStrictEqual([]);
    });

    test('the check of a nearly full This Mac repairs by a free whose folder the owner types', async () => {
        // Given - This Mac, whose disk of 10 GiB has 740 MB free
        const tight = newMachine(thisMac, configured, 'linux').on(bootable(full(ubuntu)));

        // When - the check is read
        const found = await nearlyFull(context, tight);

        // Then - its repair names the home's .cache, which a yes alone never empties there
        expect(found.map((one) => one.repair)).toStrictEqual([
            'run `spwn-next storage free --folder .cache`',
        ]);
    });
});
