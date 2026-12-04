import { settled } from '@spwn/test/double';

import { asking } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { installOf } from '../../../contract/plugins.ts';
import {
    aMac,
    archived,
    bench,
    bunned,
    cask,
    confine,
    installing,
    recordOf,
    simulates,
} from '../__setup__/bench.ts';

const context = background();

// value: how many times a machine of the proofs asked apt-cache for one name.
function asks(ran: readonly string[], name: string): number {
    return ran.filter((line) => line === `apt-cache show --no-all-versions ${name}`).length;
}

const names = ['tool', 'tool-data', 'git'];

describe('pinned', () => {
    afterEach(settled);

    test('a root step of apt installs each package at the very version the plan showed, never what the lists hold when it runs', async () => {
        // Given - dev, whose archive holds tool, its data and git at 1.0
        const { dev, root } = bench();

        // When - tool is installed on the owner's word
        const [exit] = await dev.command(...installing('tool'));

        // Then - root was asked for each package at the version the plan named it at
        expect([exit, root.asked]).toStrictEqual([
            0,
            [
                [
                    'apt-get install -y -qq tool=1.0',
                    'apt-get install -y -qq tool-data=1.0',
                    'apt-get install -y -qq git=1.0',
                ],
            ],
        ]);
    });

    test('a Bun step installs the package at the very version the plan showed', async () => {
        // Given - a Mac whose registry holds tool at 3.1.0
        const mac = bunned('{"name":"tool","version":"3.1.0"}\n', 0);

        // When - the plugin is installed on the owner's word
        const [exit] = await mac.command(
            'plugins',
            'install',
            '--on',
            'mac',
            'bunned',
            '--confirm',
            'bunned',
        );

        // Then - Bun was asked for tool at 3.1.0, never for tool at whatever it holds then
        expect([
            exit,
            mac.ran.includes('bun add -g tool@3.1.0'),
            mac.ran.includes('bun add -g tool'),
        ]).toStrictEqual([0, true, false]);
    });

    test('an update names each package at the version apt answers, and its root step upgrades to that very version', async () => {
        // Given - tool installed
        const { dev, root } = bench();
        await dev.command(...installing('tool'));

        // When - it is updated
        const [exit, answered] = await dev.command('plugins', 'update', '--on', 'dev', 'tool');

        // Then - each step says the package at its version, and root was asked for that version alone
        expect([
            exit,
            [...answered.matchAll(/"does":"(?<does>[^"]*)"/gu)].map((one) => one.groups?.does),
            root.asked.at(-1),
        ]).toStrictEqual([
            0,
            [
                'update tool (1.0) with apt for tool',
                'update tool-data (1.0) with apt for tool',
                'update git (1.0) with apt for tool',
            ],
            [
                'apt-get install -y -qq --only-upgrade tool=1.0',
                'apt-get install -y -qq --only-upgrade tool-data=1.0',
                'apt-get install -y -qq --only-upgrade git=1.0',
            ],
        ]);
    });

    test('an install is asked for its name in the words of what it does: it installs and runs, never destroys', () => {
        // Given - what an install of tool says before it runs
        const said = asking(installOf.confirm({ plugin: 'tool' }));

        // Then - the sentence a person reads says the install, under the code of a name typed again
        expect([said.nameNeeded.code, said.nameNeeded.when]).toStrictEqual([
            'confirmation.name-needed',
            'the call installs and runs what is named above, and its name was not typed again to confirm it',
        ]);
    });

    test('an update named by no plugin, as its usage writes it, updates every plugin the machine holds', async () => {
        // Given - tool installed
        const { dev, root } = bench();
        await dev.command(...installing('tool'));

        // When - the update is asked bare
        const [exit] = await dev.command('plugins', 'update', '--on', 'dev');

        // Then - tool was updated, as when named
        expect([exit, root.asked.at(-1)?.[0]]).toStrictEqual([
            0,
            'apt-get install -y -qq --only-upgrade tool=1.0',
        ]);
    });

    test('an install asks each manager again for every name it planned before its first record is written', async () => {
        // Given - dev, and what apt-cache was asked at the first write of a record
        const { dev, shelf } = bench();
        let atFirstWrite: readonly number[] | undefined;
        shelf.putting = () => {
            atFirstWrite ??= names.map((name) => asks(dev.ran, name));
        };

        // When - tool is installed on the owner's word
        const [exit] = await dev.command(...installing('tool'));

        // Then - each name was asked twice, at the plan and again, before anything was recorded
        expect([exit, atFirstWrite]).toStrictEqual([0, [2, 2, 2]]);
    });

    test('an update asks apt again for every name its record holds before root is asked', async () => {
        // Given - tool installed, and what apt-cache was asked when root is asked for the update
        const { dev, root } = bench();
        await dev.command(...installing('tool'));
        dev.ran.splice(0);
        let atRoot: readonly number[] | undefined;
        root.authorizing = () => {
            atRoot ??= names.map((name) => asks(dev.ran, name));
        };

        // When - it is updated
        const [exit] = await dev.command('plugins', 'update', '--on', 'dev', 'tool');

        // Then - each name was asked twice before root was asked
        expect([exit, atRoot]).toStrictEqual([0, [2, 2, 2]]);
    });

    test('a move asks its manager again once the old copy is removed: a version changed meanwhile refuses the new install before it is recorded or run as root', async () => {
        // Given - tool installed, then apt's lists refreshed while root is asked for the removal of the move
        const { dev, root, shelf } = bench();
        await dev.command(...installing('tool'));
        simulates(dev, 'tool');
        root.ran.splice(0);
        root.authorizing = () => {
            dev.answer(
                'Package: tool\nVersion: 9.9\n',
                0,
                'apt-cache',
                'show',
                '--no-all-versions',
                'tool',
            );
        };

        // When - it is moved to apt
        const told = await dev.command('plugins', 'move', '--on', 'dev', 'tool', '--to', 'apt');
        const record = await recordOf(shelf, context, 'tool');

        // Then - refused by name: the old copy went, nothing of the new install was recorded or run as root
        expect([told, root.ran, record]).toStrictEqual([
            [
                2,
                '',
                'plugins.no-such-package: tool: apt holds "tool" at 9.9, not at the 1.0 the plan showed',
            ],
            ['apt-get remove -y -qq tool'],
            undefined,
        ]);
    });

    test('an apt plugin refreshes the lists of apt as root once, before apt is first asked, and pins the version the archive holds then, never the one the image listed', async () => {
        // Given - dev, whose lists name tool at 0.9, a version the archive dropped, until they are refreshed
        const { dev, root } = bench();
        dev.answer(
            'Package: tool\nVersion: 0.9\n',
            0,
            'apt-cache',
            'show',
            '--no-all-versions',
            'tool',
        );
        root.refreshing = () => {
            archived(dev, 'tool');
        };

        // When - tool is installed on the owner's word
        const [exit] = await dev.command(...installing('tool'));
        const first = dev.ran.findIndex((line) => line.startsWith('apt-cache '));

        // Then - one refresh, before the first ask, its rights given back; the step pins 1.0, and the re-ask held it
        expect([
            exit,
            root.refreshed.length,
            (root.refreshed[0] ?? Infinity) <= first,
            root.refreshEnded,
            root.asked[0]?.[0],
        ]).toStrictEqual([0, 1, true, 1, 'apt-get install -y -qq tool=1.0']);
    });

    test('a refresh of the lists of apt that fails refuses the install before apt is asked, a record written or root asked for a step', async () => {
        // Given - dev, whose apt cannot refresh its lists
        const { dev, root, shelf } = bench();
        root.refreshExit = 100;

        // When - tool is installed on the owner's word
        const told = await dev.command(...installing('tool'));

        // Then - refused by the refresh, nothing asked, recorded or run as root
        expect([
            told,
            dev.ran.some((line) => line.startsWith('apt-cache ')),
            await recordOf(shelf, context, 'tool'),
            root.asked,
        ]).toStrictEqual([
            [1, '', 'plugins.step-failed: tool: refresh the lists of apt (exit 100)'],
            false,
            undefined,
            [],
        ]);
    });

    test('an update and a move refresh the lists of apt before apt is asked for the version they pin', async () => {
        // Given - tool installed
        const { dev, root } = bench();
        await dev.command(...installing('tool'));
        simulates(dev, 'tool');
        const before = root.refreshed.length;

        const refreshedFirst = async (...words: readonly string[]): Promise<readonly unknown[]> => {
            dev.ran.splice(0);
            const from = root.refreshed.length;
            const [exit] = await dev.command(...words);
            const at = dev.ran.findIndex((line) => line.startsWith('apt-cache '));
            const runs = root.refreshed.slice(from);
            return [exit, runs.length, at !== -1 && (runs[0] ?? Infinity) <= at];
        };

        // When - it is updated, then moved to apt
        const updated = await refreshedFirst('plugins', 'update', '--on', 'dev', 'tool');
        const moved = await refreshedFirst('plugins', 'move', '--on', 'dev', 'tool', '--to', 'apt');

        // Then - each refreshed once, before its first ask of apt-cache
        expect([before, updated, moved]).toStrictEqual([1, [0, 1, true], [0, 1, true]]);
    });

    test('a cask step asks Homebrew again just before it runs: a version changed since the plan refuses it, and Homebrew installs nothing', async () => {
        // Given - a Mac whose Homebrew holds zed at 2.0, then at 2.1 once the plan's record is written
        const [mac, shelf] = aMac(confine);
        shelf.putting = () => {
            mac.answer(
                cask('zed').replace('"2.0"', '"2.1"'),
                0,
                'brew',
                'info',
                '--cask',
                '--json=v2',
                'zed',
            );
        };

        // When - zed is installed on the owner's word
        const told = await mac.command(
            'plugins',
            'install',
            '--on',
            'mac',
            'zed',
            '--confirm',
            'zed',
        );

        // Then - refused by name, and Homebrew installed nothing
        expect([
            told,
            mac.ran.includes('env HOMEBREW_NO_AUTO_UPDATE=1 brew install --cask zed'),
        ]).toStrictEqual([
            [
                2,
                '',
                'plugins.no-such-package: zed: Homebrew holds "zed" at 2.1, not at the 2.0 the plan showed',
            ],
            false,
        ]);
    });
});
