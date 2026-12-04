import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    aMac,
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
