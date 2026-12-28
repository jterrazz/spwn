import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { taken } from '../../../../hypervisor/contract/modes.ts';
import {
    base,
    bookOn,
    builder,
    code,
    devFile,
    devGuest,
    from,
    plant,
    plantAt,
    tagged,
} from '../../../__tests__/image/images.ts';
import type { Project } from '../../../__tests__/image/images.ts';
import { locks } from '../../../composition.ts';
import { here } from '../../../contract/images.ts';
import {
    buildFailed,
    nameHeld,
    noImage,
    noRecipe,
    running,
    unpinned,
} from '../../../contract/modes.ts';

const context = background();

// value: a hypervisor that refuses every make as the name taken.
function takenOnCreate(opened: Hypervisor): Hypervisor {
    return {
        console: async (asked, name, lines) => await opened.console(asked, name, lines),
        create: async (_asked, name) => await Promise.reject(taken.of(name)),
        delete: async (asked, name, expected) => {
            await opened.delete(asked, name, expected);
        },
        exec: async (asked, name, command) => await opened.exec(asked, name, command),
        fetch: async (...args) => await opened.fetch(...args),
        identity: async (asked, name) => (await opened.identity?.(asked, name)) ?? '',
        guests: async (asked) => await opened.guests(asked),
        leased: async (asked, name) => await opened.leased(asked, name),
        located: async (asked, name) => await opened.located(asked, name),
        opened: async (asked, onNetwork, lockdown) =>
            await opened.opened(asked, onNetwork, lockdown),
        rename: async (asked, was, to) => {
            await opened.rename(asked, was, to);
        },
        resize: async (asked, name, size) => {
            await opened.resize(asked, name, size);
        },
        sized: async (asked, name) => await opened.sized(asked, name),
        start: async (asked, name, start) => {
            await opened.start(asked, name, start);
        },
        stop: opened.stop.bind(opened),
    };
}

function project(...files: readonly (readonly [string, Map<string, string>])[]): Project {
    return new Map(files);
}

describe('build', () => {
    test('testAnImageIsBuiltFromItsPinnedBaseInAGuestSpwnMade', async () => {
        // Given - a Machinefile whose vm.image.from pins the Ubuntu base
        const technology = new Technology();
        const [i, b] = builder(technology, inProcess(), project([devFile, from(base)]));

        // When - its image is built, then shown and listed
        const done = await i.build(context, { machinefile: devFile });
        const asked = technology.asked();
        const shown = await i.show(context, { image: 'dev' });
        const listed = await i.list(context, {});

        // Then - it was made from a guest Spwn made, baked and sealed while it ran, which is gone after
        expect([
            done,
            asked,
            b.baked,
            b.marked,
            b.sealed,
            b.running,
            [...b.made.keys()],
            shown,
            listed.images.map((one) => one.name),
        ]).toStrictEqual([
            { built: ['dev'], current: [] },
            [
                `fetch ${devGuest} ${base}`,
                `boot ${devGuest}`,
                `stop ${devGuest}`,
                `create dev ${devGuest}`,
                `delete ${devGuest}`,
            ],
            [`bake ${devGuest} ${devFile}`],
            [true],
            [`seal ${devGuest} linux`],
            [true],
            [],
            {
                fetched: '2026-11-30T09:00:00Z',
                name: 'dev',
                source: base,
                state: here,
                system: 'linux',
            },
            ['macos', 'macos-xcode', 'dev'],
        ]);
    });

    test('testAFailedBuildLeavesNoImageNoBuildGuestAndNoRecord', async () => {
        // Given - a build whose image phase fails
        const technology = new Technology();
        const shelf = inProcess();
        const [i, b] = builder(technology, shelf, project([devFile, from(base)]));
        b.fail = new Error('plugins: git: install (exit 100)');

        // When - its image is built
        const built = await code(i.build(context, { machinefile: devFile }));
        const left = await technology.guests();
        const [, found] = await bookOn(shelf).get(context, 'dev');

        // Then - it failed, and left no image, no build guest and no record of either
        expect([built, left, [...b.made.keys()], found, technology.asked()]).toStrictEqual([
            buildFailed.code,
            [],
            [],
            false,
            [
                `fetch ${devGuest} ${base}`,
                `boot ${devGuest}`,
                `stop ${devGuest}`,
                `delete ${devGuest}`,
            ],
        ]);
    });

    test('testABuildWhoseBaseLoginCannotBeLockedMakesNoImage', async () => {
        // Given - a build whose base's own login cannot be locked
        const technology = new Technology();
        const shelf = inProcess();
        const [i, b] = builder(technology, shelf, project([devFile, from(base)]));
        b.unsealed = new Error('lock the password of its user admin: exit 1');

        // When - its image is built
        const built = await code(i.build(context, { machinefile: devFile }));
        const left = await technology.guests();
        const [, found] = await bookOn(shelf).get(context, 'dev');

        // Then - it failed, and left no image, no build guest and no record of either
        expect([built, left, [...b.made.keys()], found]).toStrictEqual([
            buildFailed.code,
            [],
            [],
            false,
        ]);
    });

    test('testAMachineFromABuiltImageIsLockedDownAsItsBaseSystemAsks', async () => {
        // Given - an image built from the Linux base and one from a macOS base, and a record whose build has not ended
        const macBase =
            'ghcr.io/cirruslabs/macos-tahoe-xcode@sha256:3333333333333333333333333333333333333333333333333333333333333333';
        const technology = new Technology();
        technology.registry(macBase, 'macos');
        const shelf = inProcess();
        const [i, b] = builder(
            technology,
            shelf,
            project([devFile, from(base)], ['machines/xcode.yaml', from(macBase)]),
        );
        await i.build(context, { machinefile: `${devFile} machines/xcode.yaml` });
        plant(shelf, {
            fetched: '',
            machinefile: 'machines/half.yaml',
            name: 'half',
            source: base,
        });
        const lockdown = locks(shelf);

        // When - what a machine made from each is locked down by is read
        const read = [
            await lockdown(context, 'xcode'),
            await lockdown(context, 'dev'),
            await lockdown(context, 'macos'),
        ];
        const half = await code(lockdown(context, 'half'));

        // Then - each guest was sealed as its system, macOS locks and Linux not, and a build not ended is refused
        expect([b.sealed, read, half]).toStrictEqual([
            [`seal ${devGuest} linux`, 'seal build-xcode macos'],
            [true, false, true],
            buildFailed.code,
        ]);
    });

    test('testABaseNamedByATagIsRefusedAndNothingIsFetched', async () => {
        // Given - a Machinefile whose base is named by a tag that moves
        const technology = new Technology();
        const [i, b] = builder(technology, inProcess(), project([devFile, from(tagged)]));

        // When - its image is built
        const built = await code(i.build(context, { machinefile: devFile }));

        // Then - it is unpinned, nothing was fetched, and nothing is left marked or baked
        expect([built, technology.asked(), [...b.made.keys()], b.baked]).toStrictEqual([
            unpinned.code,
            [],
            [],
            [],
        ]);
    });

    test.each([
        ['machines/bare.yaml'],
        ['machines/extra.yaml'],
        ['machines/macos.yaml'],
        ['machines/Upper.yaml'],
        ['machines/none.yaml'],
    ] as const)('testAMachinefileThatMakesNoImageIsRefusedBeforeAnything: %s', async (file) => {
        // Given - files with no vm.image.from, a word of vm unread, a fetched image's name, a bad name, and no file
        const technology = new Technology();
        const files = project(
            [devFile, from(base)],
            ['machines/bare.yaml', new Map([['plugins', '["git"]']])],
            [
                'machines/extra.yaml',
                new Map([['vm', `{"image":{"from":"${base}"},"lifetime":"ephemeral"}`]]),
            ],
            ['machines/macos.yaml', from(base)],
            ['machines/Upper.yaml', from(base)],
        );
        const [i, b] = builder(technology, inProcess(), files);

        // When - the dev file and that one are built
        const built = await code(i.build(context, { machinefile: `${devFile} ${file}` }));

        // Then - the call is refused whole, and nothing was asked or marked
        expect([built, technology.asked(), [...b.made.keys()]]).toStrictEqual([
            noRecipe.code,
            [],
            [],
        ]);
    });

    test('a bare build skips an unchanged recipe and replaces the image of a changed one', async () => {
        // Given - the dev image built
        const technology = new Technology();
        const files = project([devFile, from(base)]);
        const [i] = builder(technology, inProcess(), files);
        await i.build(context, { machinefile: devFile });

        // When - a bare build runs, then the file changes and a bare build runs again
        const same = await i.build(context, { machinefile: '' });
        files.get(devFile)?.set('plugins', '["git","node"]');
        const changed = await i.build(context, { machinefile: '' });

        // Then - the unchanged file is current and the changed one is built beside the old image, then swapped
        expect([same, changed, technology.asked().slice(5)]).toStrictEqual([
            { built: [], current: ['dev'] },
            { built: ['dev'], current: [] },
            [
                `fetch build-dev ${base}`,
                'boot build-dev',
                'stop build-dev',
                'create next-dev build-dev',
                'delete build-dev',
                'delete dev',
                'rename next-dev dev',
            ],
        ]);
    });

    test.each([[devGuest], ['dev']] as const)(
        'testAGuestMadeByHandIsNeverTakenByABuild: %s',
        async (name) => {
            // Given - a guest of that name made by hand
            const technology = new Technology({ disk: 20, name });
            const [i, b] = builder(technology, inProcess(), project([devFile, from(base)]));

            // When - the image is built
            const built = await code(i.build(context, { machinefile: devFile }));

            // Then - the build is refused, and the guest is neither asked for nor marked
            expect([built, technology.asked(), [...b.made.keys()]]).toStrictEqual([
                nameHeld.code,
                [],
                [],
            ]);
        },
    );

    test('testABuildWhoseImageRunsIsRefusedAndNothingIsAsked', async () => {
        // Given - the dev image built, and its guest running
        const technology = new Technology();
        const [i, b] = builder(technology, inProcess(), project([devFile, from(base)]));
        await i.build(context, { machinefile: devFile });
        await fake(technology).start(context, 'dev', {
            lockdown: undefined,
            network: 'behind',
            shares: [],
        });
        const before = technology.asked().length;

        // When - it is built again
        const built = await code(i.build(context, { machinefile: devFile }));

        // Then - the build is refused as running, and no guest was asked for or marked
        expect([built, technology.asked().slice(before), [...b.made.keys()]]).toStrictEqual([
            running.code,
            [],
            [],
        ]);
    });

    test('testARecordWhoseBuildHasNotEndedIsNoImageToRebuildFrom', async () => {
        // Given - the record of a build that has not ended, its time empty, and the Machinefile it names
        const technology = new Technology();
        const shelf = inProcess();
        const [i] = builder(technology, shelf, project([devFile, from(base)]));
        plant(shelf, { fetched: '', machinefile: devFile, name: 'dev', source: base });

        // When - a bare build runs and the images are listed
        const built = await i.build(context, { machinefile: '' });
        const listed = await i.list(context, {});

        // Then - nothing was built, and the image is not listed
        expect([built, technology.asked(), listed.images.map((one) => one.name)]).toStrictEqual([
            { built: [], current: [] },
            [],
            ['macos', 'macos-xcode'],
        ]);
    });

    test('testARecordKeptUnderAnotherNameThanItsOwnIsNoImageBuilt', async () => {
        // Given - a guest named dev, and under that key the record of an image named other, built from the dev file
        const technology = new Technology();
        const shelf = inProcess();
        const [i] = builder(technology, shelf, project([devFile, from(base)]));
        await fake(technology).fetch(context, 'dev', base);
        plantAt(shelf, 'dev', {
            fetched: '2026-10-01T09:00:00Z',
            machinefile: devFile,
            name: 'other',
            source: base,
        });
        const before = technology.asked().length;

        // When - a bare build runs, the images are listed, and the image is shown
        const built = await i.build(context, { machinefile: '' });
        const listed = await i.list(context, {});
        const shown = await code(i.show(context, { image: 'dev' }));

        // Then - nothing was built, the image is not listed, and it is no image
        expect([
            built,
            technology.asked().slice(before),
            listed.images.map((one) => one.name),
            shown,
        ]).toStrictEqual([{ built: [], current: [] }, [], ['macos', 'macos-xcode'], noImage.code]);
    });

    test('testAMachinefilePathWithANulIsRefusedBeforeAnything', async () => {
        // Given - a Machinefile whose path holds a NUL, under a project that holds it
        const technology = new Technology();
        const file = 'ma\u0000chines/dev.yaml';
        const [i, b] = builder(technology, inProcess(), project([file, from(base)]));

        // When - it is built
        const built = await code(i.build(context, { machinefile: file }));

        // Then - it makes no image, and nothing was asked or marked
        expect([built, technology.asked(), [...b.made.keys()]]).toStrictEqual([
            noRecipe.code,
            [],
            [],
        ]);
    });

    test('testABuildWhoseImageIsTakenLeavesNoBuildGuest', async () => {
        // Given - a hypervisor that refuses every make as the name taken
        const technology = new Technology();
        const [i, b] = builder(technology, inProcess(), project([devFile, from(base)]), {
            opened: takenOnCreate(fake(technology)),
        });

        // When - the image is built
        const built = await code(i.build(context, { machinefile: devFile }));
        const left = await technology.guests();

        // Then - it failed, and left no build guest and no record of it
        expect([built === '', left, [...b.made.keys()]]).toStrictEqual([false, [], []]);
    });
});
