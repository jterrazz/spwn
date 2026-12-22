import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { compose } from '../../../composition.ts';
import {
    bench,
    escalates,
    installing,
    recordOf,
    removal,
    scriptSum,
    Shelf,
    simulates,
} from '../__setup__/bench.ts';
import type { Bench } from '../__setup__/bench.ts';
import { homeless } from '../__setup__/home.adapter.ts';

const context = background();
const encoder = new TextEncoder();

// value: whether a failure says, along its chain, that the guard of an admin step was killed, as the Machinefile
// reads it to stop its whole plan.
function unsupervised(error: unknown): boolean {
    for (let at: unknown = error; held(at) !== undefined; at = held(at)?.unwrap()) {
        if (held(at)?.mode.code === 'system.root-unsupervised') {
            return true;
        }
    }
    return false;
}

// value: the key `plugins` carried with the rights of one authorization asked of the proofs' port, as a Machinefile
// carries it; the failure it answers, if any.
async function carriedByKey(
    benched: Bench,
    wanted: string,
    gone: readonly string[],
): Promise<Error | undefined> {
    const { dev, part, root } = benched;
    const prepared = await part.keys?.[0]?.prepare?.(context, dev, wanted, gone);
    const authorized = await root.authorize(context, []);
    const carried = await prepared?.carry?.(given(context), async (ran, step) => {
        const [program = '', ...args] = step.run();
        const done = await authorized.run(ran, { args, program });
        return { exit: done.exit, output: done.output };
    });
    return carried?.[1];
}

const app = 'app:\n    install:\n        apt: [plain]\n';

function settingTo(to: string): string {
    return `files:\n    - from: keys\n      to: ${to}\n${app}`;
}

const outside =
    "lands outside the home of the machine's user: a file lands at a path from `~/` that climbs nowhere";

const unlit = 'echo fine\n';

// value: the `mcpServers` files the evil plugin keeps, by the path its file names each by.
const evilServers: Readonly<Record<string, string>> = {
    'control.json': String.raw`{"mcpServers":{"lore":{"command":"npx","args":["lore@1.0.0","a\u0007b"]}}}`,
    'moving.json': '{"mcpServers":{"lore":{"command":"npx","args":["-y","lore@latest"]}}}',
    'plain.json': '{"mcpServers":{"hub":{"type":"http","url":"http://hub.example/mcp"}}}',
    'twice.json':
        '{"mcpServers":{"lore":{"command":"npx","args":["lore@1.0.0"]},"lore":{"command":"npx","args":["lore@1.0.0"]}}}',
    'valued.json':
        '{"mcpServers":{"lore":{"command":"npx","args":["lore@1.0.0"],"env":{"TOKEN":"s3cret"}}}}',
};

describe('guards', () => {
    afterEach(settled);

    test.each([
        [
            'a file that climbs out of the home',
            settingTo('../../.ssh/authorized_keys'),
            `plugins.unfit: evil: its file "../../.ssh/authorized_keys" ${outside}`,
        ],
        [
            'a file from the root',
            settingTo('/etc/sudoers.d/x'),
            `plugins.unfit: evil: its file "/etc/sudoers.d/x" ${outside}`,
        ],
        [
            'a file whose path holds NUL',
            settingTo(String.raw`"~/a\0b"`),
            `plugins.unfit: evil: its file "~/a\\u0000b" ${outside}`,
        ],
        [
            'a skill taken from a repository that climbs',
            `skills:\n    - name: lore\n      summary: 'Lore.'\n      repo: ../..\n      path: lore\n      ref: 0123456789abcdef0123456789abcdef01234567\n${app}`,
            'plugins.unfit: evil: its skill lore is taken from "../..", which is no repository: write it as `owner/name`, neither of them `.` or `..`',
        ],
        [
            'a skill taken from a folder that climbs',
            `skills:\n    - name: lore\n      summary: 'Lore.'\n      repo: someone/lore\n      path: skills/../../etc\n      ref: 0123456789abcdef0123456789abcdef01234567\n${app}`,
            'plugins.unfit: evil: its skill lore is taken from the folder "skills/../../etc", which climbs: a folder of the repository is named from its root, with no `.` or `..`',
        ],
        [
            'an MCP server started with a control letter',
            `mcp:\n    from: control.json\n${app}`,
            'plugins.unfit: evil: its server lore is started with a word that holds a control letter',
        ],
        [
            'an MCP server given a value where a variable is',
            `mcp:\n    from: valued.json\n    accounts:\n        TOKEN: one\n${app}`,
            `plugins.unfit: evil: the variable TOKEN of its server lore is given "s3cret": a variable is handed under its own name, \`TOKEN: \${TOKEN}\`, never as a value; its account for TOKEN is given to no \${TOKEN} of "valued.json"`,
        ],
        [
            'an MCP server named twice',
            `mcp:\n    from: twice.json\n${app}`,
            'plugins.unfit: evil: its MCP servers\' file "twice.json" is refused: it names the server lore twice: a plugin gives a server once',
        ],
        [
            'an MCP server at no exact version',
            `mcp:\n    from: moving.json\n${app}`,
            'plugins.unfit: evil: its server lore is started by "npx" with "lore@latest": a server is started by `npx` or `uvx`, its package first at its exact version, as `@scope/name@1.2.3`',
        ],
        [
            "an MCP servers' file the store does not hold",
            `mcp:\n    from: absent.json\n${app}`,
            'plugins.unfit: evil: its MCP servers\' file "absent.json" is not read from the store\'s folder, so what it puts on a machine cannot be consented to',
        ],
        [
            'an MCP server reached over plain http',
            `mcp:\n    from: plain.json\n${app}`,
            'plugins.unfit: evil: its server hub is reached at "http://hub.example/mcp", which is no address of https',
        ],
        [
            "an MCP servers' file that climbs out of the store",
            `mcp:\n    from: ../../etc/mcp.json\n${app}`,
            'plugins.unfit: evil: its MCP servers\' file is taken from "../../etc/mcp.json", which is no path inside the store\'s folder: a file is taken by a path relative to it that climbs nowhere',
        ],
        [
            'a script fetched from a file of the machine',
            "app:\n    install:\n        script:\n            - url: 'file:///etc/passwd'\n              installed-if: { path: ~/.it }\n",
            'plugins.unfit: evil: its script is fetched from "file:///etc/passwd", which is no plain address of https: a script is fetched over https alone, with no space, no control letter and no user or password before its host',
        ],
    ])(
        'a manifest with %s is refused as unfit before any record is written and anything is fetched',
        async (_what, manifest, sentence) => {
            // Given - dev, and a plugin whose manifest names a place a plugin may not reach
            const { dev, root, shelf } = bench();
            for (const [from, servers] of Object.entries(evilServers)) {
                root.files.set(`evil/${from}`, servers);
            }
            root.library.set('evil', `kind: plugin\nsummary: 'Evil.'\n${manifest}`);

            // When - it is installed on the owner's word
            const told = await dev.command(...installing('evil'));
            const rows = await shelf.rows(context);

            // Then - refused in its sentence; nothing was fetched, recorded, or run as root or as the user
            expect([
                told,
                [...rows.keys()],
                root.asked,
                dev.ran.filter((line) => line !== 'uname -s' && !line.startsWith('dpkg-query ')),
            ]).toStrictEqual([[2, '', sentence], [], [], []]);
        },
    );

    test('the shipped forms of a file, a skill and a script are read as the plugin API reads them', async () => {
        // Given - dev, and a plugin with a file the store holds, a skill of a repository and a script of https
        const { dev, root } = bench();
        root.files.set('fine/theme', '{}');
        root.library.set(
            'fine',
            "kind: plugin\nsummary: 'Fine.'\nfiles:\n    - from: theme\n      to: ~/.config/zed/settings.json\nskills:\n    - name: lore\n      summary: 'Lore.'\n      repo: vercel-labs/agent-browser\n      path: skills/agent-browser\n      ref: 8e9f220d597179f9176e1b0c99f569fd2ef40f8e\napp:\n    install:\n        script:\n            - url: https://bun.sh/install\n              installed-if: { path: ~/.it }\n",
        );
        dev.answer(
            unlit,
            0,
            'curl',
            '-fsSL',
            '--globoff',
            '--proto',
            '=https',
            '--proto-redir',
            '=https',
            'https://bun.sh/install',
        );
        dev.answer('', 0, '/bin/sh', '-c', unlit);

        // When - it is shown, then installed
        const shown = await dev.command('plugins', 'show', '--on', 'dev', 'fine');
        const installed = await dev.command(...installing('fine'));

        // Then - both are answered
        expect([shown[0], shown[2], installed[0], installed[2]]).toStrictEqual([0, '', 0, '']);
    });

    test('an admin step whose guard was killed stops the plan as unsupervised: nothing runs after it, the rights are given back, and its record is not read against the machine', async () => {
        // Given - dev, whose port answers the first step of tool as one whose guard was killed after it landed
        const { dev, root, shelf } = bench();
        root.unsupervised = 'apt-get install -y -qq --no-remove tool=1.0';

        // When - tool is installed
        const told = await dev.command(...installing('tool'));
        const record = await recordOf(shelf, context, 'tool');

        // Then - unsupervised, nothing ran after it, the rights went back, and the record stays begun without a receipt
        expect([told, root.ran, root.ended, record?.added, record?.begun]).toStrictEqual([
            [1, '', 'plugins.root-unsupervised: dev: system.root-unsupervised: apt-get'],
            ['apt-get update -qq', 'apt-get install -y -qq --no-remove tool=1.0'],
            1,
            [],
            true,
        ]);
    });

    test('an admin step that ran past its bound in a guest stops the plan and tells the owner it may still run: nothing runs after it, the rights are given back, and its record is not read against the machine', async () => {
        // Given - dev, whose port answers the first step of tool as one that ran past its bound
        const { dev, root, shelf } = bench();
        root.tooLong = 'apt-get install -y -qq --no-remove tool=1.0';

        // When - tool is installed
        const told = await dev.command(...installing('tool'));
        const record = await recordOf(shelf, context, 'tool');

        // Then - the owner told it may still run, nothing ran after it, the rights went back, the record stays begun
        expect([told, root.ran, root.ended, record?.added, record?.begun]).toStrictEqual([
            [1, '', 'plugins.root-unsupervised: dev: system.too-long: apt-get'],
            ['apt-get update -qq', 'apt-get install -y -qq --no-remove tool=1.0'],
            1,
            [],
            true,
        ]);
    });

    test('the key whose admin step ran past its bound answers a failure the Machinefile stops its plan on, and takes nothing back after it', async () => {
        // Given - tool applied by the key, then a port that answers the install of other as past its bound
        const benched = bench();
        const { dev, root, shelf } = benched;
        root.library.set(
            'other',
            "kind: plugin\nsummary: 'Other.'\napp:\n    sudo: true\n    install:\n        apt: [other]\n",
        );
        root.hold('other', false);
        simulates(dev, 'tool');
        await carriedByKey(benched, '["tool"]', []);
        root.tooLong = 'apt-get install -y -qq --no-remove other=1.0';
        root.ran.splice(0);

        // When - the key is carried for other, with tool gone
        const failed = await carriedByKey(benched, '["other"]', ['tool']);
        const record = await recordOf(shelf, context, 'other');

        // Then - unsupervised over too-long, the removal of tool never ran, and other's record stays as begun
        expect([failed?.message, root.ran, record?.added, record?.begun]).toStrictEqual([
            'plugins.root-unsupervised: dev: system.too-long: apt-get',
            ['apt-get update -qq', 'apt-get install -y -qq --no-remove other=1.0'],
            [],
            true,
        ]);
    });

    test('a removal whose guard was killed keeps its record whole, so the removal can be taken again', async () => {
        // Given - tool installed, then a port that answers its removal as one whose guard was killed after it ran
        const { dev, root, shelf } = bench();
        simulates(dev, 'tool');
        await dev.command(...installing('tool'));
        root.unsupervised = 'apt-get remove -y -qq tool';

        // When - tool is removed
        const told = await dev.command(...removal('tool'));
        const record = await recordOf(shelf, context, 'tool');

        // Then - unsupervised, the rights given back, and the record kept as it was
        expect([told, root.ended, record?.added]).toStrictEqual([
            [1, '', 'plugins.root-unsupervised: dev: system.root-unsupervised: apt-get'],
            2,
            ['tool'],
        ]);
    });

    test('the key whose admin step had its guard killed answers a failure the Machinefile reads as unsupervised, and takes nothing back after it', async () => {
        // Given - tool applied by the key, then a port that kills the guard of the install of other
        const benched = bench();
        const { dev, root, shelf } = benched;
        root.library.set(
            'other',
            "kind: plugin\nsummary: 'Other.'\napp:\n    sudo: true\n    install:\n        apt: [other]\n",
        );
        root.hold('other', false);
        simulates(dev, 'tool');
        await carriedByKey(benched, '["tool"]', []);
        root.unsupervised = 'apt-get install -y -qq --no-remove other=1.0';
        root.ran.splice(0);

        // When - the key is carried for other, with tool gone
        const failed = await carriedByKey(benched, '["other"]', ['tool']);
        const record = await recordOf(shelf, context, 'other');

        // Then - unsupervised along its chain, the removal of tool never ran, and other's record stays as begun
        expect([failed?.message, unsupervised(failed), root.ran, record?.added]).toStrictEqual([
            'plugins.root-unsupervised: dev: system.root-unsupervised: apt-get',
            true,
            ['apt-get update -qq', 'apt-get install -y -qq --no-remove other=1.0'],
            [],
        ]);
    });

    test('the key carried without the owner word runs no step whose writes are unknown, and writes no record', async () => {
        // Given - dev and the brick's key, asked for the script
        const { dev, part, root, shelf } = bench();
        const prepared = await part.keys?.[0]?.prepare?.(context, dev, '["script"]', []);
        const authorized = await root.authorize(context, []);

        // When - the plan is carried with no word given
        const carried = await prepared?.carry?.(context, async (ran, step) => {
            const [program = '', ...args] = step.run();
            const done = await authorized.run(ran, { args, program });
            return { exit: done.exit, output: done.output };
        });
        const rows = await shelf.rows(context);

        // Then - refused before anything ran or was recorded
        expect([
            carried?.[1]?.message,
            dev.ran.includes('/bin/sh -c install-it'),
            [...rows.keys()],
        ]).toStrictEqual([
            `plugins.unknown-writes: script: run the install script of script:\ninline command from plugin ${scriptSum}:\n+install-it: it runs a script, whose writes are not declared`,
            false,
            [],
        ]);
    });

    test('an admin step is asked of the port of the machine named alone, and a step of the user runs on that machine alone', async () => {
        // Given - dev, and a removal of plain, which apt takes as root
        const { dev, root } = bench();
        const [started] = await dev.command(...installing('plain'));
        expect(started).toBe(0);
        root.asked.splice(0);
        simulates(dev, 'plain');

        // When - tool is installed, then plain removed
        await dev.command(...installing('tool'));
        await dev.command(...removal('plain'));

        // Then - root was asked of dev alone, its simulation ran as the user on dev, and no file of a home was reached
        expect([
            [...new Set(root.machines)],
            dev.ran.includes('apt-get -s remove plain'),
            dev.ran.filter((line) => line.startsWith('read: ') || line.startsWith('remove: ')),
        ]).toStrictEqual([['dev'], true, []]);
    });

    test('on This Mac a plugin whose step writes the home runs only once the owner typed its name: neither bare nor --yes runs it', async () => {
        // Given - This Mac, with Homebrew and Bun, and a plugin installed by bun into the home
        const manifest = encoder.encode(
            "kind: plugin\nsummary: 'By bun.'\napp:\n    install:\n        bun: tool\n",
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
        const mac = homeless(newMachine(thisMac, part))
            .answer('Darwin\n', 0, 'uname', '-s')
            .answer('', 0, 'brew', 'list', '--cask')
            .answer('1.4.5\n', 0, 'bun', '--version')
            .answer('', 0, 'bun', 'pm', 'ls', '-g')
            .answer('{"name":"tool","version":"3.1.0"}\n', 0, 'bun', 'pm', 'view', 'tool', '--json')
            .answer('', 0, 'bun', 'add', '-g', 'tool@3.1.0');

        // When - it is installed bare, with --yes, then with its name typed again
        const bare = await mac.command('plugins', 'install', 'bunned');
        const yes = await mac.command('plugins', 'install', 'bunned', '--yes');
        const unran = mac.ran.includes('bun add -g tool@3.1.0');
        const [exit, answered] = await mac.command(
            'plugins',
            'install',
            'bunned',
            '--confirm',
            'bunned',
        );

        // Then - the first two run nothing; the third runs it and says it writes the home's `.bun`
        expect([bare[0], yes[0], unran]).toStrictEqual([2, 2, false]);
        expect([
            exit,
            mac.ran.includes('bun add -g tool@3.1.0'),
            answered.includes('"writes":[".bun"]'),
        ]).toStrictEqual([0, true, true]);
    });
});
