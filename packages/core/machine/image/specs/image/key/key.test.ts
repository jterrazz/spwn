import { Key } from '../../../../../extension/key.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import { writes } from '../../../../../extension/vocabulary.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { base, builtBase, code, from } from '../../../__tests__/image/images.ts';
import { keyOf, knows, locks, pinned } from '../../../composition.ts';
import { noRecipe } from '../../../contract/modes.ts';
import { fetched, find, recipeOf } from '../../../internal/domain/image.ts';

const context = background();

async function nothing(): Promise<never> {
    return await Promise.reject(new Error('no machine'));
}

// value: a machine no proof of this file reaches: the key `vm` plans with no machine in mind.
const nowhere: Machine = {
    address: nothing,
    configuration: () => new Map(),
    engine: () => 0,
    entries: nothing,
    facts: () => ({ arch: '', distro: '', like: [], role: 'host', system: '', version: '' }),
    guest: () => false,
    history: nothing,
    home: nothing,
    installed: nothing,
    installedEach: nothing,
    name: () => '',
    mark: () => '',
    now: () => '1970-01-01T00:00:00.000Z',
    read: nothing,
    readEach: nothing,
    remember: nothing,
    remove: nothing,
    root: nothing,
    run: nothing,
    runGiven: nothing,
    turn: nothing,
    fileNaming: nothing,
    turnedHere: nothing,
    upheld: nothing,
    turnedOn: nothing,
};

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

describe('key', () => {
    test('testTheKeyVMBakesThroughTheKeyThatInstallsPlugins', async () => {
        // Given - the key vm handed the key that installs plugins, and a document that bakes git and mise
        const installer = new Installs();
        const vm = keyOf(installer.key());
        const baking = `{"image":{"from":"${base}","bake":["git","mise"]}}`;

        // When - it is accepted, prepared, carried out, and a document that bakes nothing is prepared
        const accepted = vm.accepts?.(baking);
        const prepared = await vm.prepare?.(context, nowhere, baking, ['node']);
        const carried = await prepared?.carry?.(context, nothing);
        const none = await vm.prepare?.(context, nowhere, from(base).get('vm') ?? '', []);
        const unhanded = await code(
            keyOf(new Key({ name: 'plugins' })).prepare?.(context, nowhere, baking, []) ??
                Promise.resolve(),
        );

        // Then - in the image phase, the plugins key alone installs exactly what is baked, and a bake no key installs is refused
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
        ['"resources":{"cpus":4}', 'unknown field "resources"'],
        ['"disk":"20G"', 'unknown field "disk"'],
        ['"image":{"run":["x"]},"z":1', 'unknown field'],
    ] as const)(
        'a word of vm this build does not read is refused, never skipped: %s',
        (word, instead) => {
            // Given - the key vm, and a document that says the word
            const vm = keyOf(new Key({ name: 'plugins' }));
            const document = word.startsWith('"image"')
                ? `{${word}}`
                : `{"image":{"from":"${base}"},${word}}`;

            // When - the document is accepted
            const refused = vm.accepts?.(document);

            // Then - it is refused, naming the word
            expect(refused?.message.includes(instead)).toBe(true);
        },
    );

    test('a completed Linux image can provide a login behind the Mac', async () => {
        // Given - the image build sealed the base password and recorded its system
        const shelf = inProcess();
        const row = builtBase();
        shelf.plant(row.store, row.key, row.document);

        // When - creation asks whether that image requires a separate private macOS boot
        const privateBoot = await locks(shelf)(context, row.key);

        // Then - creation is allowed behind the Mac
        expect(privateBoot).toBe(false);
    });

    test('an image made by hand declares no policy, and a sealed build is known', async () => {
        // Given - one image with no record of Spwn's, and one whose build is recorded
        const shelf = inProcess();
        const row = builtBase();
        shelf.plant(row.store, row.key, row.document);

        // When - creation asks for the policy of each
        const answers = await Promise.all(
            ['external', row.key].map(async (name) => [
                await locks(shelf)(context, name),
                await knows(shelf)(context, name),
            ]),
        );

        // Then - neither is refused, and only the build's login is known
        expect(answers).toStrictEqual([
            [false, false],
            [false, true],
        ]);
    });

    test('testTheXcodeImageIsFetchedByItsDigestAndLockedDownAsMacOSIs', async () => {
        // Given - what the machines read of an image, over an empty memory, and a Machinefile that would build macos-xcode
        const lockdown = locks(inProcess());
        const vm = `{"image":{"from":"${base}"}}`;

        // When - the Xcode image is found among the images this build fetches, read for its lockdown, and built
        const found = find(fetched, 'macos-xcode');
        const locked = await lockdown(context, 'macos-xcode');
        const built = await code(
            Promise.resolve().then(() => recipeOf('@spwn/macos-xcode', vm, '')),
        );

        // Then - fetched by the digest of Xcode 27.2, locked down, updated by a fetch alone, never built from a file
        expect([found, locked, pinned.includes('macos-xcode'), built]).toStrictEqual([
            {
                disk: 140,
                lockdown: true,
                name: 'macos-xcode',
                source: 'ghcr.io/cirruslabs/macos-tahoe-xcode@sha256:f8315a2f627daf64ab2c4e11d29a4d267953902a16151ee28fcdd7185927c317',
                system: 'macos',
            },
            true,
            true,
            noRecipe.code,
        ]);
    });

    // invariant: every macOS image this build fetches comes from the one publisher, by a digest, and is locked down
    // before it reaches the network, its admin handled as the lockdown handles macos's.
    test('testEveryFetchedMacOSImageHasThePublisherAndTheDigestRuleOfMacOS', () => {
        // Given - the images this build fetches
        const macs = fetched.filter((one) => one.system === 'macos');

        // When - each is read against the publisher, the digest rule and the lockdown
        const off = macs.filter(
            (one) =>
                !one.lockdown ||
                !/^ghcr\.io\/cirruslabs\/macos-tahoe-[a-z]+@sha256:[0-9a-f]{64}$/u.test(one.source),
        );

        // Then - both macOS images are there, and none breaks the rule
        expect([macs.map((one) => one.name), off]).toStrictEqual([['macos', 'macos-xcode'], []]);
    });
});
