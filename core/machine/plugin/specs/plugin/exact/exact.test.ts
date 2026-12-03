import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import { exactly } from '../../../internal/application/exact.ts';
import {
    aMac,
    archived,
    bench,
    cask,
    confine,
    escalates,
    installing,
    recordOf,
    Shelf,
    simulates,
} from '../__setup__/bench.ts';

const context = background();
const encoder = new TextEncoder();

function asking(name: string): string {
    return `kind: plugin\nsummary: 'Evil.'\napp:\n    methods:\n        - family: debian\n          needs: [sudo]\n          apt: ['${name}']\n`;
}

// value: a Mac of the proofs with one plugin, installed by Bun, and what Bun's registry answers of its name.
function bunned(answer: string, exit: number): Machine {
    const manifest = encoder.encode(
        "kind: plugin\nsummary: 'By bun.'\napp:\n    methods:\n        - os: macos\n          bun: tool\n",
    );
    const part = compose({
        escalates,
        plugin: async (_context, name) =>
            await Promise.resolve(
                name === 'bunned'
                    ? ([manifest, true] as const)
                    : ([new Uint8Array(), false] as const),
            ),
        plugins: async () => await Promise.resolve(['bunned']),
        shelf: new Shelf(),
    });
    return newMachine('mac', part)
        .answer('Darwin\n', 0, 'uname', '-s')
        .answer('', 0, 'brew', 'list', '--cask')
        .answer(answer, exit, 'bun', 'pm', 'view', 'tool', '--json')
        .answer('', 0, 'bun', 'add', '-g', 'tool')
        .answer('', 0, 'bun', 'add', '-g', 'tool@3.1.0');
}

// value: how many times a machine of the proofs asked apt-cache for one name.
function asks(ran: readonly string[], name: string): number {
    return ran.filter((line) => line === `apt-cache show --no-all-versions ${name}`).length;
}

const installed = ['plugins', 'install', '--on', 'mac', 'bunned', '--confirm', 'bunned'];

describe('exact', () => {
    afterEach(settled);

    test.each([
        [
            'other packages, as it answers a pattern',
            'xy+',
            'Package: ubuntu-proxy-manager\nVersion: 0.1\n\nPackage: squid-deb-proxy-client\nVersion: 0.8\n',
            0,
        ],
        [
            'the package without its mark, which it would then install',
            'git+',
            'Package: git\nVersion: 1:2.43.0\n',
            0,
        ],
        ['no package', 'nosuch', 'E: No packages found\n', 100],
        ['the package, in an answer that failed', 'half', 'Package: half\nVersion: 1.0\n', 100],
        ['nothing, as it answers a virtual package', 'awk', '', 0],
        [
            'the package among others',
            'python3.1',
            'Package: python3.1\nVersion: 3.1\n\nPackage: python3.12\nVersion: 3.12\n',
            0,
        ],
        ['the package with no version', 'bare', 'Package: bare\n', 0],
        [
            'the package at a version that is no version',
            'odd',
            'Package: odd\nVersion: 1.0 $(id)\n',
            0,
        ],
    ])(
        'a name apt-cache answers with %s is refused before any record is written and root is asked',
        async (_what, name, answer, exit) => {
            // Given - a plugin that asks apt, as root, for a name the archive does not hold as exactly one package
            const { dev, root, shelf } = bench();
            root.library.set('evil', asking(name));
            dev.answer(answer, exit, 'apt-cache', 'show', '--no-all-versions', name);

            // When - it is installed on the owner's word
            const told = await dev.command(...installing('evil'));
            const rows = await shelf.rows(context);

            // Then - refused by name; nothing was recorded, asked of root or run
            expect([told, [...rows.keys()], root.asked, root.ran]).toStrictEqual([
                [
                    2,
                    '',
                    `plugins.no-such-package: evil: apt holds no package named exactly "${name}"`,
                ],
                [],
                [],
                [],
            ]);
        },
    );

    test('the plan of an install names each package as apt holds it, at the version apt-cache answered', async () => {
        // Given - dev, whose archive holds tool at one version and its data at another
        const { dev } = bench();
        dev.answer(
            'Package: tool\nVersion: 2:1.4+dfsg-3~ubuntu1\n',
            0,
            'apt-cache',
            'show',
            '--no-all-versions',
            'tool',
        );

        // When - tool is installed on the owner's word
        const [exit, answered] = await dev.command(...installing('tool'));

        // Then - each step says the package and its version
        expect([
            exit,
            [...answered.matchAll(/"does":"(?<does>[^"]*)"/gu)].map((one) => one.groups?.does),
        ]).toStrictEqual([
            0,
            [
                'install tool (2:1.4+dfsg-3~ubuntu1) with apt for tool',
                'install tool-data (1.0) with apt for tool',
                'install git (1.0) with apt for tool',
            ],
        ]);
    });

    test('an update asks apt-cache for each name its record holds first: one the archive no longer holds as one package is refused before root is asked', async () => {
        // Given - tool installed, then its data gone from the archive, where a pattern now answers for it
        const { dev, root } = bench();
        await dev.command(...installing('tool'));
        dev.answer(
            'Package: tool-database\nVersion: 1.0\n',
            0,
            'apt-cache',
            'show',
            '--no-all-versions',
            'tool-data',
        );
        const asked = root.asked.length;

        // When - it is updated
        const told = await dev.command('plugins', 'update', '--on', 'dev', 'tool');

        // Then - refused by name, and root was not asked again
        expect([told, root.asked.length - asked]).toStrictEqual([
            [
                2,
                '',
                'plugins.no-such-package: tool: apt holds no package named exactly "tool-data"',
            ],
            0,
        ]);
    });

    test.each([
        ['apt', 'sudo-'],
        ['apt', 'git:arm64'],
        ['apt', 'gi*'],
        ['cask', 'evil/tap/x'],
    ])(
        'a record of the way %s that holds %s, no name of one package, is unreadable: nothing is removed over it',
        async (way, name) => {
            // Given - a record laid by hand that holds what its manager would read as more than a name
            const { dev, root, shelf } = bench();
            archived(dev, name);
            shelf.lay(
                'plain on dev',
                `{"kind":"install","machine":"dev","plugin":"plain","way":"${way}","names":["${name}"],"added":["${name}"],"source":"sha256:${'0'.repeat(64)}"}`,
            );

            // When - plain is removed
            const told = await dev.command('plugins', 'remove', '--on', 'dev', 'plain', '--yes');

            // Then - refused as unreadable, and no manager was asked anything
            expect([told, root.asked, dev.ran.filter((line) => line !== 'uname -s')]).toStrictEqual(
                [
                    [
                        1,
                        '',
                        `plugins.record-unreadable: plain on dev: it holds "${name}", which is no name of one package`,
                    ],
                    [],
                    [],
                ],
            );
        },
    );

    test.each([
        ['another token, as it answers a cask renamed', cask('zed-editor'), 0],
        ['a cask of another tap', cask('zed', 'evil/tap/zed'), 0],
        [
            'two casks',
            '{"formulae":[],"casks":[{"token":"zed","full_token":"zed","version":"2.0"},{"token":"zed","full_token":"zed","version":"2.0"}]}',
            0,
        ],
        ['no cask', 'Error: Cask "zed" is unavailable\n', 1],
        ['no JSON', 'zed: 2.0\n', 0],
    ])(
        'a cask Homebrew answers with %s is refused before it is recorded or installed',
        async (_what, answer, exit) => {
            // Given - a Mac whose Homebrew does not hold zed as exactly one cask of that token
            const [mac, shelf] = aMac(confine);
            mac.answer(answer, exit, 'brew', 'info', '--cask', '--json=v2', 'zed');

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
            const rows = await shelf.rows(context);

            // Then - refused by name; nothing was recorded or installed
            expect([
                told,
                [...rows.keys()],
                mac.ran.includes('brew install --cask zed'),
            ]).toStrictEqual([
                [2, '', 'plugins.no-such-package: zed: Homebrew holds no cask named exactly "zed"'],
                [],
                false,
            ]);
        },
    );

    test('the plan of a cask names it at the version Homebrew answered, read past what Homebrew warns of', async () => {
        // Given - a Mac whose Homebrew warns before it answers zed
        const [mac] = aMac(confine);
        mac.answer(
            `Warning: some tap is stale\n${cask('zed')}`,
            0,
            'brew',
            'info',
            '--cask',
            '--json=v2',
            'zed',
        );

        // When - zed is installed on the owner's word
        const [exit, answered] = await mac.command(
            'plugins',
            'install',
            '--on',
            'mac',
            'zed',
            '--confirm',
            'zed',
        );

        // Then - its step says the cask and its version
        expect([
            exit,
            answered.includes('"does":"install the cask zed (2.0) for zed"'),
        ]).toStrictEqual([0, true]);
    });

    test.each([
        ['no package', 'error: 404 Not Found: https://registry.example/tool\n', 1],
        ['a package of another name', '{"name":"tool-lts","version":"3.1.0"}\n', 0],
        ['a package with no version', '{"name":"tool"}\n', 0],
    ])(
        'a name the registry of Bun answers with %s is refused before anything is installed',
        async (_what, answer, exit) => {
            // Given - a Mac whose registry does not hold tool as exactly one package of that name
            const mac = bunned(answer, exit);

            // When - the plugin is installed on the owner's word
            const told = await mac.command(...installed);

            // Then - refused by name, and Bun installed nothing
            expect([told, mac.ran.includes('bun add -g tool')]).toStrictEqual([
                [
                    2,
                    '',
                    'plugins.no-such-package: bunned: Bun holds no package named exactly "tool"',
                ],
                false,
            ]);
        },
    );

    test('a move asks the manager it moves to for each name first: one it does not hold as one package is refused before the old copy is removed', async () => {
        // Given - tool installed, then its data gone from the archive, where a pattern now answers for it
        const { dev, root, shelf } = bench();
        await dev.command(...installing('tool'));
        dev.answer(
            'Package: tool-database\nVersion: 1.0\n',
            0,
            'apt-cache',
            'show',
            '--no-all-versions',
            'tool-data',
        );
        const ran = root.ran.length;

        // When - it is moved to apt
        const told = await dev.command('plugins', 'move', '--on', 'dev', 'tool', '--to', 'apt');
        const record = await recordOf(shelf, context, 'tool');

        // Then - refused by name; nothing was removed, and its record is as its install left it
        expect([told, root.ran.length - ran, record?.added, record?.begun]).toStrictEqual([
            [
                2,
                '',
                'plugins.no-such-package: tool: apt holds no package named exactly "tool-data"',
            ],
            0,
            ['tool'],
            undefined,
        ]);
    });

    test.each([
        ['apt', '-oDPkg::Pre-Invoke::=id'],
        ['apt', 'sudo-'],
        ['cask', 'evil/tap/x'],
        ['bun', 'https://evil.example/x.tgz'],
    ])(
        'the manager of the way %s is never handed %s, no name of one package, even to be asked whether it holds it',
        async (way, name) => {
            // Given - a machine of the proofs that would answer anything it is asked
            const { dev } = bench();
            dev.ran.splice(0);

            // When - the name is confirmed for a plugin
            const refused = await exactly(context, dev, { plugin: 'evil', way }, [name]).then(
                () => '',
                (error: unknown) => (error instanceof Error ? error.message : ''),
            );

            // Then - refused, and the machine ran nothing
            expect([refused.startsWith('plugins.no-such-package: evil: '), dev.ran]).toStrictEqual([
                true,
                [],
            ]);
        },
    );

    test('the plan of a Bun install names the package at the version the registry answered', async () => {
        // Given - a Mac whose registry holds tool
        const mac = bunned('{"name":"tool","version":"3.1.0"}\n', 0);

        // When - the plugin is installed on the owner's word
        const [exit, answered] = await mac.command(...installed);

        // Then - its step says the package and its version
        expect([
            exit,
            answered.includes('"does":"install tool (3.1.0) with bun for bunned"'),
        ]).toStrictEqual([0, true]);
    });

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
        const [exit] = await mac.command(...installed);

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
            atFirstWrite ??= ['tool', 'tool-data', 'git'].map((name) => asks(dev.ran, name));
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
            atRoot ??= ['tool', 'tool-data', 'git'].map((name) => asks(dev.ran, name));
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
        expect([told, mac.ran.includes('brew install --cask zed')]).toStrictEqual([
            [
                2,
                '',
                'plugins.no-such-package: zed: Homebrew holds "zed" at 2.1, not at the 2.0 the plan showed',
            ],
            false,
        ]);
    });
});
