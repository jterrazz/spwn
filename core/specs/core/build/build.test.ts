import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { background } from '../../../kernel/confirmation/context.ts';
import { lay } from '../__setup__/laid.ts';
import { debian, imaged, kitted, library, otherBase, shelving } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import type { Guests } from '../__setup__/tart.ts';

const decoder = new TextDecoder();

// value: the image of a registry the Machinefiles of the proofs start from, held to its digest.
const base =
    'ghcr.io/cirruslabs/ubuntu@sha256:2222222222222222222222222222222222222222222222222222222222222222';

// value: a macOS base the same registry holds, by its repository and held to its digest.
const macRepository = 'ghcr.io/cirruslabs/macos-tahoe-base';
const macBase = `${macRepository}@sha256:${'3'.repeat(64)}`;

// value: the Debian guests of the proofs, whose manager holds `tool` once apt installed it as root in that guest, as
// the oracle's system of the proofs says after an install.
function baking(rooted: string[]): Guests {
    const guests = debian(rooted);
    return {
        ...guests,
        answers: (name, command) => {
            const held = rooted.some(
                (line) => line.startsWith(`${name}: `) && line.includes('apt-get'),
            );
            return command[0] === 'dpkg-query' && held
                ? { errors: '', exit: 0, output: '1.0\n' }
                : guests.answers?.(name, command);
        },
    };
}

// value: the composed core over the machine of the double that stands for an image of a registry, its Library the
// proofs' own (the plugin `tool`, the Machinefiles `kit` and `@studio/base`, each baking it), and its build guests a
// Debian; every command a guest ran as root.
async function building(): Promise<{ readonly on: Fleet; readonly rooted: string[] }> {
    const rooted: string[] = [];
    const on = await fleet([{ name: 'ubuntu', recorded: false, running: false, whole: true }], {
        besides: library,
        guests: baking(rooted),
    });
    return { on, rooted };
}

// value: the record of the plugins installed on a machine, as the memory keeps it.
async function installed(on: Fleet, machine: string): Promise<string> {
    const rows = await on.rows();
    const row = rows.find(
        (one) => one.store === 'plugins.installs' && one.key === `tool on ${machine}`,
    );
    return row === undefined ? '' : decoder.decode(row.document);
}

afterEach(settled);

describe('build', () => {
    afterEach(released);

    // invariant: an image built from a Machinefile that bakes a plugin holds it: its image phase, carried out on the build
    // guest, installs it through the path of `plugins install`, its admin step run through the port of root of a guest
    // Spwn made, and the install is recorded for that guest, with the digest of its app.
    test('testAnImageBuiltFromAMachinefileThatBakesGitHoldsGitRecorded: the image phase installs what the file bakes as root on the build guest, and records it', async () => {
        // Given - the composed core, and a project whose machines/dev.yaml bakes the Library's plugin `tool`
        const { on, rooted } = await building();
        lay(
            join(on.project, 'machines/dev.yaml'),
            `vm:\n    image:\n        from: ${base}\n        bake: [tool]\n`,
        );

        // When - the owner builds it
        const [exit, out, told] = await on.run('images', 'build', 'machines/dev.yaml');

        // Then - dev is built, its guest installed tool by apt as root, and the install is recorded for that guest
        const record = await installed(on, 'build-dev');
        expect([exit, told, out.includes('dev')]).toStrictEqual([0, '', true]);
        expect(
            rooted.some((line) => line.startsWith('build-dev: ') && line.includes('apt-get')),
        ).toBe(true);
        expect([record.includes('tool'), record.includes('sha256:')]).toStrictEqual([true, true]);
    });

    // invariant: a build takes a Library name where it takes a path: the Machinefile of a shared source and one of the
    // owner's own Library are read from the Library, named after the file, and read from it again by a bare build, which
    // finds them current; a name the Library does not hold is no recipe.
    test('testAnImageIsBuiltFromAMachinefileOfTheLibraryByItsName: a shared and an own Library name are built, a bare build finds both current, and a name no source holds is image.no-recipe', async () => {
        // Given - the composed core, whose Library holds `@studio/base` and `kit`
        const { on } = await building();

        // When - both are built by their names, then a bare build, then a name the Library does not hold
        const [built, said] = await on.run('images', 'build', '@studio/base', 'kit');
        const recorded = await installed(on, 'build-base');
        const bare = on.calls.find((handler) => handler.meta().name === 'images.build');
        const current = JSON.stringify(await bare?.invoke(background(), '{}'));
        const [none, , refused] = await on.run('images', 'build', '@studio/none');

        // Then - both are built, base's bake went through the plugins key, both are current, an unheld name no recipe
        expect([built, said.includes('base'), said.includes('kit')]).toStrictEqual([0, true, true]);
        expect(recorded).toContain('tool');
        expect(current).toBe('{"built":[],"current":["base","kit"]}');
        expect([none, refused.startsWith('image.no-recipe')]).toStrictEqual([2, true]);
    });

    // invariant: an image of the Library is listed by `images list`, absent until it is built, under the whole last word
    // of its Library name; `images update <it>` builds it from its pinned base, sealed, baking what it cooks from its own
    // source's plugins; it is then here, and a second update finds it current (plan amendment 112).
    test('an image of the Library is listed absent until built, images update builds it under its whole last word, and it is then here and current', async () => {
        // Given - the composed core, whose Library holds the image `@studio/ubuntu-24.04`, cooking `tool`
        const rooted: string[] = [];
        const on = await fleet([{ name: 'ubuntu', recorded: false, running: false, whole: true }], {
            besides: imaged,
            guests: baking(rooted),
        });
        const asked = async (call: string, input: string): Promise<string> =>
            JSON.stringify(
                await on.calls
                    .find((handler) => handler.meta().name === call)
                    ?.invoke(background(), input),
            );

        // When - the images are listed, the image is updated by its name, then listed and updated again
        const before = await asked('images.list', '{}');
        const updated = await asked('images.update', '{"image":"ubuntu-24.04"}');
        const after = await asked('images.list', '{}');
        const again = await asked('images.update', '{"image":"ubuntu-24.04"}');

        // Then - absent before, built from its base on its build guest with its plugin as root, here after, then current
        expect(before).toContain(
            `{"name":"ubuntu-24.04","system":"","source":"${base}","state":"absent"}`,
        );
        expect(updated).toBe('{"current":[],"fetched":["ubuntu-24.04"]}');
        expect(
            rooted.some(
                (line) => line.startsWith('build-ubuntu-24-04: ') && line.includes('apt-get'),
            ),
        ).toBe(true);
        expect(after).toContain(
            `{"name":"ubuntu-24.04","system":"linux","source":"${base}","state":"here","fetched":"2026-11-30T00:00:00Z"}`,
        );
        expect(again).toBe('{"current":["ubuntu-24.04"],"fetched":[]}');
    });

    // invariant: an image built here is that image for `images update` as it is for `images list` and `images show`: a
    // Library image under its name is never built over it, so the update asks nothing and leaves its source as built
    // (plan amendment 118, SMOKE-FIX's re-check finding 1).
    test('an image built here is never rebuilt by images update from a Library image of the same name', async () => {
        // Given - the composed core, whose Library holds the Machinefile `kit` and the image `@studio/kit` of another base
        const rooted: string[] = [];
        const on = await fleet([{ name: 'ubuntu', recorded: false, running: false, whole: true }], {
            besides: kitted,
            guests: baking(rooted),
        });
        const asked = async (call: string, input: string): Promise<string> =>
            JSON.stringify(
                await on.calls
                    .find((handler) => handler.meta().name === call)
                    ?.invoke(background(), input),
            );

        // When - the owner builds `kit` from his Machinefile, shows it, updates it by its name, and shows it again
        const [built] = await on.run('images', 'build', 'kit');
        const before = await asked('images.show', '{"image":"kit"}');
        const [, updated] = await on.run('images', 'update', 'kit');
        const after = await asked('images.show', '{"image":"kit"}');

        // Then - kit is built from its Machinefile's base, and the update fetched nothing and left that base
        expect([built, before.includes(base)]).toStrictEqual([0, true]);
        expect(updated).not.toContain('"fetched":["kit"]');
        expect([after.includes(base), after.includes(otherBase)]).toStrictEqual([true, false]);
    });

    // invariant: `images update` of an image of the Library builds it, so it says each refusal of a build as it is, as
    // `images build` does: a file that makes no recipe is image.no-recipe, and an unpinned base and a failed build are
    // declared too, never a failure its declaration does not list (plan amendment 118, SMOKE-FIX's re-check finding 2).
    test('images update of a Library image whose build is refused says the refusal of the build, declared', async () => {
        // Given - the composed core, whose Library holds an image cooking no list of names
        const on = await fleet([{ name: 'ubuntu', recorded: false, running: false, whole: true }], {
            besides: shelving(
                new Map([
                    [
                        '@studio/broken',
                        `kind: image\nsummary: 'Broken.'\nfrom: ${base}\ncooked: tool\n`,
                    ],
                ]),
            ),
            guests: baking([]),
        });

        // When - it is updated by its name, and the declaration of the update is read
        const [exit, , told] = await on.run('images', 'update', 'broken');
        const declared = on.calls
            .find((handler) => handler.meta().name === 'images.update')
            ?.meta()
            .errors.map((mode) => mode.code);

        // Then - the refusal is the build's own, and the update declares every refusal of a build
        expect([exit, told.split(':')[0]]).toStrictEqual([2, 'image.no-recipe']);
        expect(
            ['image.no-recipe', 'image.unpinned', 'image.build-failed'].filter(
                (code) => !(declared ?? []).includes(code),
            ),
        ).toStrictEqual([]);
    });

    // invariant: `images update` of an image of the Library reads the file of that image alone, so a file of the Library
    // that makes no recipe never refuses the update of another image (STATE "Owed by T5-STORIES-2").
    test('images update of a Library image reads its own file alone: another file of the Library that makes no recipe refuses nothing', async () => {
        // Given - the composed core, whose Library holds an image cooking no list of names, before a sound image
        const on = await fleet([{ name: 'ubuntu', recorded: false, running: false, whole: true }], {
            besides: shelving(
                new Map([
                    [
                        '@studio/broken',
                        `kind: image\nsummary: 'Broken.'\nfrom: ${base}\ncooked: tool\n`,
                    ],
                    [
                        '@studio/sound',
                        `kind: image\nsummary: 'Sound.'\nfrom: ${base}\ncooked: []\n`,
                    ],
                ]),
            ),
            guests: baking([]),
        });

        // When - the sound image is updated by its name
        const said = await on.run('images', 'update', 'sound');

        // Then - it is built, and nothing is refused
        expect(said).toStrictEqual([0, '{"current":[],"fetched":["sound"]}', '']);
    });

    // invariant: a machine is made from an image of the Library by the image's own name, its dot kept: the image is
    // judged by the grammar of an image's name, never by a machine's (plan amendment 118, SMOKE-REAL's S4).
    test('a machine is made from the Library image ubuntu-24.04 once images update built it', async () => {
        // Given - the composed core, whose Library holds the image `@studio/ubuntu-24.04`, updated
        const on = await fleet([{ name: 'ubuntu', recorded: false, running: false, whole: true }], {
            besides: imaged,
            guests: baking([]),
        });
        const [updated] = await on.run('images', 'update', 'ubuntu-24.04');

        // When - a machine is made from it by its name
        const [made, said, told] = await on.run(
            'machines',
            'create',
            'web',
            '--image',
            'ubuntu-24.04',
        );

        // Then - the machine is made
        expect([updated, made, told, said.includes('"name":"web"')]).toStrictEqual([
            0,
            0,
            '',
            true,
        ]);
    });

    // invariant: a plugin installed on a machine that is stopped is refused by the failure every call on a machine
    // declares, the machine unreachable and why, never by one its declaration does not list (plan amendment 118,
    // SMOKE-REAL's S7).
    test('a plugin installed on a stopped machine is refused extension.machine-unreachable, declared', async () => {
        // Given - the composed core, and a machine made from an image built from the Library's `kit`, never started
        const on = await fleet([{ name: 'ubuntu', recorded: false, running: false, whole: true }], {
            besides: library,
            guests: baking([]),
        });
        const [built] = await on.run('images', 'build', 'kit');
        const [made] = await on.run('machines', 'create', 'web', '--image', 'kit');

        // When - the plugin `tool` is installed on it on the owner's word
        const [exit, said, told] = await on.run(
            'plugins',
            'install',
            '--on',
            'web',
            'tool',
            '--confirm',
            'tool',
        );

        // Then - refused as unreachable, with the machine stopped as its cause
        expect([built, made, exit, said]).toStrictEqual([0, 0, 1, '']);
        expect(told).toStartWith('extension.machine-unreachable: web: machine.not-running: web');
    });

    // invariant: a build guest is no machine to an extension call by name: a plugin install, update or removal and a
    // Machinefile apply that name it are refused as extension.no-machine before anything runs, while the engine's own
    // bake of its image still reaches it, and a machine of the owner's is reached as it was (LA-L9D, LA-L9C read).
    test('a call of an extension that names a build guest is refused extension.no-machine: plugins install, update and remove, and machinefile apply; a machine of the owner is not', async () => {
        // Given - the composed core, a machine dev and a build guest build-dev, both running
        const rooted: string[] = [];
        const on = await fleet(
            [
                { name: 'dev', running: true, whole: true },
                { built: true, name: 'build-dev', running: true, whole: true },
            ],
            { besides: library, guests: baking(rooted) },
        );
        const seen = ['--seen', '0000000000000000'];

        // When - each call names the build guest, then one names dev
        const told = [
            await on.run('plugins', 'install', '--on', 'build-dev', 'tool', '--confirm', 'tool'),
            await on.run('plugins', 'update', '--on', 'build-dev', '--confirm', 'build-dev'),
            await on.run('plugins', 'remove', '--on', 'build-dev', 'tool', '--confirm', 'tool'),
            await on.run('machinefile', 'apply', '--on', 'build-dev', ...seen, '--yes'),
        ].map((one) => one[2]);
        const owned = await on.run('plugins', 'update', '--on', 'dev', '--confirm', 'dev');

        // Then - the four are refused as no machine, none ran a command as root, and dev is not refused so
        expect(told).toStrictEqual(
            Array.from({ length: 4 }, () => 'extension.no-machine: build-dev'),
        );
        expect([rooted, owned[2].startsWith('extension.no-machine')]).toStrictEqual([[], false]);
    });

    // invariant: a build guest is no machine to any lookup by name, whoever asks: a beat and a switch of an extension
    // that name it are refused extension.no-machine and write nothing, while a machine of the owner's is reached as it
    // was (LA-L9E: the refusal sits in the one lookup by name, not in each caller).
    test('a beat and a switch of an extension that name a build guest are refused extension.no-machine, and write no row; a machine of the owner is not refused', async () => {
        // Given - the composed core over example, a machine dev and a build guest build-dev, both running
        const on = await fleet(
            [
                { name: 'dev', running: true, whole: true },
                { built: true, name: 'build-dev', running: true, whole: true },
            ],
            { besides: library, extensions: [example()], guests: baking([]) },
        );
        const before = (await on.rows()).length;

        // When - a beat, a switch off and a switch on each name the build guest, then a beat names dev
        const told = [
            await on.run('engine', 'beat', 'build-dev'),
            await on.run('extensions', 'off', 'example', '--machine', 'build-dev'),
            await on.run('extensions', 'on', 'example', '--machine', 'build-dev'),
        ].map((one) => [one[0], one[2]]);
        const owned = await on.run('engine', 'beat', 'dev');

        // Then - the three are refused as no machine and wrote nothing, and dev is not refused so
        expect(told).toStrictEqual(
            Array.from({ length: 3 }, () => [2, 'extension.no-machine: build-dev']),
        );
        expect([(await on.rows()).length - before, owned[2].startsWith('extension.no-machine')]).toStrictEqual([
            0,
            false,
        ]);
    });

    // invariant: a build by the Library name of an image names the image after the whole last word of that name, the
    // dot of its version kept, never cut as an extension (plan amendment 112: `ubuntu-24.04`, not `ubuntu-24`).
    test('an image of the Library built by its Library name is named after its whole last word', async () => {
        // Given - the composed core, whose Library holds the image `@studio/ubuntu-24.04`
        const rooted: string[] = [];
        const on = await fleet([{ name: 'ubuntu', recorded: false, running: false, whole: true }], {
            besides: imaged,
            guests: baking(rooted),
        });

        // When - it is built by its Library name
        const [built, said, told] = await on.run('images', 'build', '@studio/ubuntu-24.04');

        // Then - the image built is ubuntu-24.04
        expect([built, told, said.includes('ubuntu-24.04')]).toStrictEqual([0, '', true]);
        expect(rooted.some((line) => line.startsWith('build-ubuntu-24-04: '))).toBe(true);
    });

    // invariant: a machine made from an image built here has no login by the password its base gave: from a Linux base,
    // the build locked the password of `admin` as root, through the port of root of a guest Spwn made, before the image
    // was made from the guest, and the machine starts behind the Mac; from a macOS base, the machine is held to the
    // lockdown a machine of a fetched macOS image is, run at its start before it reaches the network, which keeps it
    // off the network while no key of this Mac can take the password's place.
    test('testAMachineMadeFromABuiltImageHasNoDefaultPasswordLogin: the Linux base locks admin before its image is made, and a machine of the macOS base is held to its lockdown at its start', async () => {
        // Given - the composed core over a registry that holds the Ubuntu base and a macOS base, and a Machinefile of each
        const rooted: string[] = [];
        const on = await fleet(
            [
                { name: 'ubuntu', recorded: false, running: false, whole: true },
                { name: 'macos', recorded: false, running: false, whole: true },
            ],
            {
                besides: library,
                guests: {
                    ...baking(rooted),
                    bases: { [macRepository]: { machine: 'macos', os: 'darwin' } },
                    resizes: true,
                    route: '   route to: default\n  interface: en0\n',
                },
            },
        );
        lay(join(on.project, 'machines/dev.yaml'), `vm:\n    image:\n        from: ${base}\n`);
        lay(join(on.project, 'machines/xcode.yaml'), `vm:\n    image:\n        from: ${macBase}\n`);

        // When - both are built, a machine is made from each, and each is started
        const [built, , told] = await on.run(
            'images',
            'build',
            'machines/dev.yaml',
            'machines/xcode.yaml',
        );
        const locked = rooted.includes('build-dev: /usr/bin/passwd -l admin');
        const inMac = rooted.filter((line) => line.startsWith('build-xcode: '));
        const made = [
            await on.run('machines', 'create', 'web', '--image', 'dev'),
            await on.run('machines', 'create', 'mac', '--image', 'xcode'),
        ].map(([exit]) => exit);
        const [web, , webTold] = await on.run('machines', 'start', 'web');
        const before = rooted.length;
        const [mac, , macTold] = await on.run('machines', 'start', 'mac');

        // Then - dev's admin locked as root, nothing run in the macOS guest, web started, mac's lockdown run and refused
        expect([built, told, locked, inMac]).toStrictEqual([0, '', true, []]);
        expect(made).toStrictEqual([0, 0]);
        expect([web, webTold]).toStrictEqual([0, '']);
        expect([
            mac === 0,
            macTold.startsWith('machine.unlocked'),
            on.asked.filter((run) => run.includes('--net-bridged') && run.includes('mac')),
        ]).toStrictEqual([false, true, []]);
        expect(rooted[before]).toBe('mac: /bin/cat /etc/ssh/ssh_host_ed25519_key.pub');
    });
});
