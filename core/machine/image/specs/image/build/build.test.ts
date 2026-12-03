import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { Key } from '../../../../../extension/key.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { taken } from '../../../../hypervisor/contract/modes.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../../hypervisor/specs/hypervisor/__setup__/technology.adapter.ts';
import { keyOf, locks } from '../../../composition.ts';
import { here } from '../../../contract/images.ts';
import { buildFailed, hostFailed, noRecipe, unpinned } from '../../../contract/modes.ts';
import {
    base,
    bookOn,
    builder,
    code,
    devFile,
    devGuest,
    from,
    plant,
    tagged,
} from '../__setup__/images.ts';
import type { Project } from '../__setup__/images.ts';

const context = background();

// value: a machine no proof of this file reaches: the key `vm` plans with no machine in mind.
const nowhere: Machine = {
    configuration: () => ({}),
    engine: () => 0,
    entries: async () => await Promise.reject(new Error('no machine')),
    guest: () => false,
    history: async () => await Promise.reject(new Error('no machine')),
    home: async () => await Promise.reject(new Error('no machine')),
    installed: async () => await Promise.reject(new Error('no machine')),
    name: () => '',
    read: async () => await Promise.reject(new Error('no machine')),
    remember: async () => await Promise.reject(new Error('no machine')),
    remove: async () => await Promise.reject(new Error('no machine')),
    root: async () => await Promise.reject(new Error('no machine')),
    run: async () => await Promise.reject(new Error('no machine')),
    turn: async () => await Promise.reject(new Error('no machine')),
    turnedOn: async () => await Promise.reject(new Error('no machine')),
};

// value: a hypervisor that refuses every make as the name taken.
function takenOnCreate(opened: Hypervisor): Hypervisor {
    return {
        console: async (asked, name, lines) => await opened.console(asked, name, lines),
        create: async (_asked, name) => await Promise.reject(taken.of(name)),
        delete: async (asked, name) => {
            await opened.delete(asked, name);
        },
        exec: async (asked, name, command) => await opened.exec(asked, name, command),
        fetch: async (asked, name, source) => await opened.fetch(asked, name, source),
        guests: async (asked) => await opened.guests(asked),
        located: async (asked, name) => await opened.located(asked, name),
        opened: async (asked, onNetwork, lockdown) => await opened.opened(asked, onNetwork, lockdown),
        rename: async (asked, was, to) => {
            await opened.rename(asked, was, to);
        },
        resize: async (asked, name, size) => {
            await opened.resize(asked, name, size);
        },
        start: async (asked, name, start) => {
            await opened.start(asked, name, start);
        },
        stop: async (asked, name) => {
            await opened.stop(asked, name);
        },
    };
}

// value: the key that installs plugins, as the key `vm` is handed it: each list it is asked to install is kept, and it
// answers one step per plugin, carried out by an act it counts.
class Installs {
    readonly asked: string[] = [];
    readonly gone: (readonly string[])[] = [];
    carried = 0;

    key(): Key {
        return new Key({
            name: 'plugins',
            prepare: async (_context, _machine, wanted, gone) => {
                this.asked.push(wanted);
                this.gone.push(gone);
                const names = JSON.parse(wanted) as unknown;
                const listed = Array.isArray(names) ? names.map(String) : [];
                return await Promise.resolve({
                    carry: async () => {
                        this.carried += 1;
                        return await Promise.resolve([[], undefined] as const);
                    },
                    removes: [],
                    steps: listed.map((name) =>
                        writes(`install ${name}`, ['apt-get', 'install', '-y', name]).asRoot(),
                    ),
                });
            },
        });
    }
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
            ['macos', 'dev'],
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
            [`fetch ${devGuest} ${base}`, `boot ${devGuest}`, `stop ${devGuest}`, `delete ${devGuest}`],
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
        expect([built, left, [...b.made.keys()], found]).toStrictEqual([buildFailed.code, [], [], false]);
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
        plant(shelf, { fetched: '', machinefile: 'machines/half.yaml', name: 'half', source: base });
        const lockdown = locks(shelf);

        // When - what a machine made from each is locked down by is read
        const read = [
            await lockdown(context, 'xcode'),
            await lockdown(context, 'dev'),
            await lockdown(context, 'macos'),
        ];
        const half = await code(lockdown(context, 'half'));

        // Then - each build guest was sealed as its system, macOS is locked down and Linux not, and a build not ended
        // is refused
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
        // Given - a project whose files make no image: no vm.image.from, a word of vm a build does not read, the name
        // of an image this build fetches, a name no image may have, and no file at all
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
        expect([built, technology.asked(), [...b.made.keys()]]).toStrictEqual([noRecipe.code, [], []]);
    });

    test('testABareBuildRebuildsOnlyWhatChanged', async () => {
        // Given - the dev image built
        const technology = new Technology();
        const files = project([devFile, from(base)]);
        const [i] = builder(technology, inProcess(), files);
        await i.build(context, { machinefile: devFile });

        // When - a bare build runs, then the file changes and a bare build runs again
        const same = await i.build(context, { machinefile: '' });
        files.get(devFile)?.set('plugins', '["git","node"]');
        const changed = await i.build(context, { machinefile: '' });

        // Then - the unchanged file is current, the changed one is built again, the image held before replaced
        expect([same, changed, technology.asked().slice(5)]).toStrictEqual([
            { built: [], current: ['dev'] },
            { built: ['dev'], current: [] },
            [
                `fetch ${devGuest} ${base}`,
                `boot ${devGuest}`,
                `stop ${devGuest}`,
                'delete dev',
                `create dev ${devGuest}`,
                `delete ${devGuest}`,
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
                hostFailed.code,
                [],
                [],
            ]);
        },
    );

    test('testABuildWhoseImageIsTakenLeavesNoBuildGuest', async () => {
        // Given - a hypervisor that refuses every make as the name taken
        const technology = new Technology();
        const [i, b] = builder(
            technology,
            inProcess(),
            project([devFile, from(base)]),
            takenOnCreate(fake(technology)),
        );

        // When - the image is built
        const built = await code(i.build(context, { machinefile: devFile }));
        const left = await technology.guests();

        // Then - it failed, and left no build guest and no record of it
        expect([built === '', left, [...b.made.keys()]]).toStrictEqual([false, [], []]);
    });

    test('testTheKeyVMBakesThroughTheKeyThatInstallsPlugins', async () => {
        // Given - the key vm handed the key that installs plugins, and a document that bakes git and mise
        const installer = new Installs();
        const vm = keyOf(installer.key());
        const baking = `{"image":{"from":"${base}","bake":["git","mise"]}}`;

        // When - it is accepted, prepared, carried out, and a document that bakes nothing is prepared
        const accepted = vm.accepts?.(baking);
        const prepared = await vm.prepare?.(context, nowhere, baking, ['node']);
        const carried = await prepared?.carry?.(context, async () => await Promise.reject(new Error('no root')));
        const none = await vm.prepare?.(context, nowhere, from(base).get('vm') ?? '', []);
        const unhanded = await code(
            keyOf(new Key({ name: 'plugins' })).prepare?.(context, nowhere, baking, []) ?? Promise.resolve(),
        );

        // Then - it is planned in the image phase, hands the plugins key exactly git and mise and nothing to take back,
        // carries that key's own act once, plans nothing for a file that bakes nothing, and refuses a bake no key installs
        expect([
            vm.phase,
            accepted,
            prepared?.steps.length,
            installer.asked,
            installer.gone,
            carried?.[1],
            installer.carried,
            none?.steps.length,
            unhanded,
        ]).toStrictEqual([
            'image',
            undefined,
            2,
            ['["git","mise"]'],
            [[]],
            undefined,
            1,
            0,
            noRecipe.code,
        ]);
    });

    test.each([
        ['"resources":{"cpus":4}', 'machines create --cpus'],
        ['"lifetime":"ephemeral"', 'machines create --ephemeral'],
        ['"network":"nat"', 'machines create --network'],
        ['"disk":"20G"', 'unknown field'],
        ['"image":{"run":["x"]},"z":1', 'unknown field'],
    ] as const)(
        'testTheRetiredWordsOfVMAreRefusedWithWhatToWriteInstead: %s',
        (word, instead) => {
            // Given - the key vm, and a document that says the word
            const vm = keyOf(new Key({ name: 'plugins' }));
            const document = word.startsWith('"image"')
                ? `{${word}}`
                : `{"image":{"from":"${base}"},${word}}`;

            // When - the document is accepted
            const refused = vm.accepts?.(document);

            // Then - it is refused, saying what to write instead
            expect(refused?.message.includes(instead)).toBe(true);
        },
    );
});
