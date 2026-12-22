import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { own } from '../../../internal/application/archive.ts';
import { exactly } from '../../../internal/application/exact.ts';
import { source } from '../../../internal/application/source.ts';
import {
    aMac,
    aptAnswers,
    archived,
    bench,
    brewing,
    cask,
    confine,
    installing,
    recordOf,
    removal,
    updating,
    zed,
} from '../__setup__/bench.ts';
import { bunned } from '../__setup__/bunned.ts';

const context = background();

function asking(name: string): string {
    return `kind: plugin\nsummary: 'Evil.'\napp:\n    install:\n        apt: ['${name}']\n`;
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
            aptAnswers(dev, answer, exit, name);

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
        aptAnswers(dev, 'Package: tool\nVersion: 2:1.4+dfsg-3~ubuntu1\n', 0, 'tool');

        // When - tool is installed on the owner's word
        const [exit, answered] = await dev.command(...installing('tool'));

        // Then - each step after the refresh of apt's lists says the package and its version
        expect([
            exit,
            [...answered.matchAll(/"does":"(?<does>[^"]*)"/gu)]
                .map((one) => one.groups?.does)
                .slice(1),
        ]).toStrictEqual([
            0,
            [
                'install tool (2:1.4+dfsg-3~ubuntu1) with apt for tool',
                'set tool-data to 1.0 with apt for tool, already on the machine',
                'set git to 1.0 with apt for tool, already on the machine',
            ],
        ]);
    });

    test('an update asks apt-cache for each name its record holds first: one the archive no longer holds as one package is refused before root is asked', async () => {
        // Given - tool installed, then its data gone from the archive, where a pattern now answers for it
        const { dev, root } = bench();
        await dev.command(...installing('tool'));
        aptAnswers(dev, 'Package: tool-database\nVersion: 1.0\n', 0, 'tool-data');
        const asked = root.asked.length;

        // When - it is updated
        const told = await dev.command(...updating('tool'));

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
            const told = await dev.command(...removal('plain'));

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
                mac.ran.includes(
                    'env HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_AUTOREMOVE=1 brew install --cask zed',
                ),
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

    // invariant: Homebrew refreshes nothing of its own before a cask's update, as before its install: the upgrade runs
    // with its auto-update off (plan amendment 109, SMOKE-FIX's re-check finding 3).
    test('the update of a cask runs Homebrew with its auto-update off', async () => {
        // Given - a Mac whose Homebrew holds zed, recorded as installed by its cask, the copy still Spwn's
        const [mac, shelf] = aMac(confine);
        const copy = String.raw`100\n7:1.000000001`;
        mac.answer('zed\n', 0, 'brew', 'list', '--cask')
            .answer('', 0, ...brewing, 'upgrade', '--cask', 'zed')
            .answer('', 0, 'brew', 'upgrade', '--cask', 'zed');
        shelf.lay(
            'zed on mac',
            `{"kind":"install","machine":"mac","plugin":"zed","way":"cask","names":["zed"],"added":["zed"],"receipts":[{"name":"zed","copy":"${copy}"}],"source":"${source(new TextEncoder().encode(zed), [])}"}`,
        );
        const { run } = mac;
        Object.defineProperty(mac, 'run', {
            value: async (...[ran, ...words]: Parameters<typeof run>) =>
                words.at(-2) === 'cask' && words.at(-1) === 'zed'
                    ? { exit: 0, output: '100\n7:1.000000001\n' }
                    : await run(ran, ...words),
        });

        // When - zed is updated
        const [exit, , told] = await mac.command(
            'plugins',
            'update',
            '--on',
            'mac',
            'zed',
            '--confirm',
            'zed',
        );

        // Then - the upgrade ran with Homebrew's auto-update off, and never bare
        expect([
            exit,
            told,
            mac.ran.filter((line) => line.includes('upgrade --cask')),
        ]).toStrictEqual([
            0,
            '',
            ['env HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_AUTOREMOVE=1 brew upgrade --cask zed'],
        ]);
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

    test('a move to a manager no method of the plugin installs by is refused plugins.no-way, before root is asked', async () => {
        // Given - tool installed, whose app installs by apt alone
        const { dev, root } = bench();
        await dev.command(...installing('tool'));
        const ran = root.ran.length;

        // When - it is moved to Homebrew
        const told = await dev.command('plugins', 'move', '--on', 'dev', 'tool', '--to', 'brew');

        // Then - refused by its name and the manager asked, and root ran nothing
        expect([told, root.ran.length - ran]).toStrictEqual([
            [2, '', 'plugins.no-way: tool by brew'],
            0,
        ]);
    });

    test('a move asks the manager it moves to for each name first: one it does not hold as one package is refused before the old copy is removed', async () => {
        // Given - tool installed, then its plugin asks for one more name, which a pattern answers for in the archive
        const { dev, root, shelf } = bench();
        await dev.command(...installing('tool'));
        const wanted = root.library.get('tool') ?? '';
        root.library.set('tool', wanted.replace('git]', 'git, other]'));
        aptAnswers(dev, 'Package: other-tool\nVersion: 1.0\n', 0, 'other');
        const ran = root.ran.length;

        // When - it is moved to apt
        const told = await dev.command('plugins', 'move', '--on', 'dev', 'tool', '--to', 'apt');
        const record = await recordOf(shelf, context, 'tool');

        // Then - refused by name; nothing was removed, and its record is as its install left it
        expect([told, root.ran.length - ran, record?.added, record?.begun]).toStrictEqual([
            [2, '', 'plugins.no-such-package: tool: apt holds no package named exactly "other"'],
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
            const refused = await exactly(context, dev, { lists: own, plugin: 'evil', way }, [
                name,
            ]).then(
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
});
