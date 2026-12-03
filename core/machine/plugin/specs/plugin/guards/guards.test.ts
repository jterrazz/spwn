import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { compose } from '../../../composition.ts';
import { bench, escalates, recordOf, Shelf, simulates } from '../__setup__/bench.ts';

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

const app = 'app:\n    methods:\n        - family: debian\n          apt: [plain]\n';

describe('guards', () => {
    afterEach(settled);

    test.each([
        [
            'a file that climbs out of the home',
            `settings:\n    - name: keys\n      summary: 'Keys.'\n      files:\n          - from: keys\n            to: ../../.ssh/authorized_keys\n${app}`,
            'plugins.unfit: evil: its file "../../.ssh/authorized_keys" lands outside the home of the machine\'s user: a file lands at a path from `~/` that climbs nowhere',
        ],
        [
            'a file from the root',
            `settings:\n    - name: keys\n      summary: 'Keys.'\n      files:\n          - from: keys\n            to: /etc/sudoers.d/x\n${app}`,
            'plugins.unfit: evil: its file "/etc/sudoers.d/x" lands outside the home of the machine\'s user: a file lands at a path from `~/` that climbs nowhere',
        ],
        [
            'a file whose path holds NUL',
            `settings:\n    - name: keys\n      summary: 'Keys.'\n      files:\n          - from: keys\n            to: "~/a\\0b"\n${app}`,
            'plugins.unfit: evil: its file "~/a\\u0000b" lands outside the home of the machine\'s user: a file lands at a path from `~/` that climbs nowhere',
        ],
        [
            'a skill taken from a repository that climbs',
            `skills:\n    - name: lore\n      summary: 'Lore.'\n      from:\n          repo: ../..\n${app}`,
            'plugins.unfit: evil: its skill lore is taken from "../..", which is no repository: write it as `owner/name`, neither of them `.` or `..`',
        ],
        [
            'a script fetched from a file of the machine',
            "app:\n    methods:\n        - os: any\n          script:\n              url: 'file:///etc/passwd'\n",
            'plugins.unfit: evil: its script is fetched from "file:///etc/passwd", which is no address of https: a script is fetched over https alone',
        ],
    ])(
        'a manifest with %s is refused as unfit before any record is written and anything is fetched',
        async (_what, manifest, sentence) => {
            // Given - dev, and a plugin whose manifest names a place a plugin may not reach
            const { dev, root, shelf } = bench();
            root.library.set('evil', `kind: plugin\nsummary: 'Evil.'\n${manifest}`);

            // When - it is installed on the owner's word
            const told = await dev.command('plugins', 'install', '--on', 'dev', 'evil', '--confirm', 'evil');

            // Then - it is refused in its sentence; nothing was fetched, recorded, run as root or run as the user
            expect(told).toStrictEqual([2, '', sentence]);
            expect([
                [...(await shelf.rows(context)).keys()],
                root.asked,
                dev.ran.filter((line) => line !== 'uname -s' && !line.startsWith('dpkg-query ')),
            ]).toStrictEqual([[], [], []]);
        },
    );

    test('the shipped forms of a file, a skill and a script are read as the plugin API reads them', async () => {
        // Given - dev, and a plugin with a file under the home, a skill of a repository and a script of https
        const { dev, root } = bench();
        root.library.set(
            'fine',
            "kind: plugin\nsummary: 'Fine.'\nsettings:\n    - name: theme\n      summary: 'Theme.'\n      files:\n          - from: theme\n            to: ~/.config/zed/settings.json\nskills:\n    - name: lore\n      summary: 'Lore.'\n      from:\n          repo: vercel-labs/agent-browser\napp:\n    methods:\n        - os: any\n          script:\n              url: https://bun.sh/install\n",
        );
        dev.answer('echo fine\n', 0, 'curl', '-fsSL', '--proto', '=https', 'https://bun.sh/install');
        dev.answer('', 0, 'sh', '-c', 'echo fine\n');

        // When - it is shown, then installed
        const [shown, , showRefused] = await dev.command('plugins', 'show', '--on', 'dev', 'fine');
        const [installed, , installRefused] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            'fine',
            '--confirm',
            'fine',
        );

        // Then - both are answered
        expect([shown, showRefused, installed, installRefused]).toStrictEqual([0, '', 0, '']);
    });

    test('an admin step whose guard was killed stops the plan as unsupervised: nothing runs after it, the rights are given back, and its record is not read against the machine', async () => {
        // Given - dev, whose port answers the first step of tool as one whose guard was killed after it landed
        const { dev, root, shelf } = bench();
        root.unsupervised = 'apt-get install -y -qq tool';

        // When - tool is installed
        const told = await dev.command('plugins', 'install', '--on', 'dev', 'tool', '--confirm', 'tool');

        // Then - unsupervised, the steps after it never ran, the rights were given back, and the record keeps all
        // the step may have added
        expect(told).toStrictEqual([
            1,
            '',
            'plugins.root-unsupervised: dev: system.root-unsupervised: apt-get',
        ]);
        expect([root.ran, root.ended, (await recordOf(shelf, context, 'tool'))?.added]).toStrictEqual([
            ['apt-get install -y -qq tool'],
            1,
            ['tool', 'tool-data'],
        ]);
    });

    test('a removal whose guard was killed keeps its record whole, so the removal can be taken again', async () => {
        // Given - tool installed, then a port that answers its removal as one whose guard was killed after it ran
        const { dev, root, shelf } = bench();
        simulates(dev, 'tool');
        await dev.command('plugins', 'install', '--on', 'dev', 'tool', '--confirm', 'tool');
        root.unsupervised = 'apt-get remove -y -qq tool';

        // When - tool is removed
        const told = await dev.command('plugins', 'remove', '--on', 'dev', 'tool', '--yes');

        // Then - unsupervised, the rights given back, and the record kept as it was
        expect(told).toStrictEqual([
            1,
            '',
            'plugins.root-unsupervised: dev: system.root-unsupervised: apt-get',
        ]);
        expect([root.ended, (await recordOf(shelf, context, 'tool'))?.added]).toStrictEqual([
            2,
            ['tool'],
        ]);
    });

    test('the key whose admin step had its guard killed answers a failure the Machinefile reads as unsupervised, and takes nothing back after it', async () => {
        // Given - tool applied by the key, then a port that kills the guard of the next install, with tool to take back
        const { dev, part, root } = bench();
        root.library.set('other', "kind: plugin\nsummary: 'Other.'\napp:\n    needs: [sudo]\n    methods:\n        - family: debian\n          apt: [other]\n");
        root.hold('other', false);
        const key = part.keys?.[0];
        const carried = async (
            wanted: string,
            gone: readonly string[],
        ): Promise<Error | undefined> => {
            const prepared = await key?.prepare?.(context, dev, wanted, gone);
            const authorized = await root.authorize(context, []);
            const [, failed] = (await prepared?.carry?.(given(context), async (ran, step) => {
                const [program = '', ...args] = step.run();
                const done = await authorized.run(ran, { args, program });
                return { exit: done.exit, output: done.output };
            })) ?? [[], undefined];
            return failed;
        };
        simulates(dev, 'tool');
        await carried('["tool"]', []);
        root.unsupervised = 'apt-get install -y -qq other';
        root.ran.splice(0);

        // When - the key is carried for other, with tool gone
        const failed = await carried('["other"]', ['tool']);

        // Then - the failure is unsupervised along its chain, and the removal of tool never ran
        expect([failed?.message, unsupervised(failed), root.ran]).toStrictEqual([
            'plugins.root-unsupervised: dev: system.root-unsupervised: apt-get',
            true,
            ['apt-get install -y -qq other'],
        ]);
    });

    test('an admin step is asked of the port of the machine named alone, and a step of the user runs on that machine alone', async () => {
        // Given - dev, and a removal of plain that runs as the user
        const { dev, root, shelf } = bench();
        shelf.lay(
            'plain on dev',
            `{"kind":"install","machine":"dev","plugin":"plain","way":"apt","names":["plain"],"added":["plain"],"source":"sha256:${'0'.repeat(64)}"}`,
        );
        root.hold('plain', true);
        simulates(dev, 'plain');
        dev.answer('', 0, 'apt-get', 'remove', '-y', '-qq', 'plain');

        // When - tool is installed, then plain removed
        await dev.command('plugins', 'install', '--on', 'dev', 'tool', '--confirm', 'tool');
        await dev.command('plugins', 'remove', '--on', 'dev', 'plain', '--yes');

        // Then - root was asked of dev alone, and no file of a home was reached
        expect([
            root.machines,
            dev.ran.includes('apt-get remove -y -qq plain'),
            dev.ran.filter((line) => line.startsWith('read: ') || line.startsWith('remove: ')),
        ]).toStrictEqual([['dev'], true, []]);
    });

    test("on This Mac a plugin whose step writes the home runs only once the owner typed its name: neither bare nor --yes runs it", async () => {
        // Given - This Mac, with Homebrew, and a plugin installed by bun into the home
        const part = compose({
            escalates,
            plugin: async (_context, name) =>
                await Promise.resolve(
                    name === 'bunned'
                        ? ([
                              encoder.encode(
                                  "kind: plugin\nsummary: 'By bun.'\napp:\n    methods:\n        - os: macos\n          bun: tool\n",
                              ),
                              true,
                          ] as const)
                        : ([new Uint8Array(), false] as const),
                ),
            plugins: async () => await Promise.resolve(['bunned']),
            shelf: new Shelf(),
        });
        const mac = newMachine(thisMac, part)
            .answer('Darwin\n', 0, 'uname', '-s')
            .answer('', 0, 'brew', 'list', '--cask')
            .answer('', 0, 'bun', 'add', '-g', 'tool');

        // When - it is installed bare, with --yes, then with its name typed again
        const bare = await mac.command('plugins', 'install', 'bunned');
        const yes = await mac.command('plugins', 'install', 'bunned', '--yes');
        const unran = mac.ran.includes('bun add -g tool');
        const [exit, answered] = await mac.command('plugins', 'install', 'bunned', '--confirm', 'bunned');

        // Then - the first two run nothing; the third runs it and says it writes the home's `.bun`
        expect([bare[0], yes[0], unran]).toStrictEqual([2, 2, false]);
        expect([exit, mac.ran.includes('bun add -g tool'), answered.includes('"writes":[".bun"]')]).toStrictEqual([
            0,
            true,
            true,
        ]);
    });
});
