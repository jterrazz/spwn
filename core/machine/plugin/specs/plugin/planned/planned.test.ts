import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { installOf, update } from '../../../contract/plugins.ts';
import { digestOf, planning, seeing } from '../__setup__/asked.ts';
import {
    archivedAt,
    archiveRead,
    bench,
    fetchedPlugin,
    installing,
    recordOf,
    removal,
    serve,
    simulates,
    simulating,
    updating,
} from '../__setup__/bench.ts';

const context = background();

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null;
}

// value: what each step of an answer does, in its order, and whether it runs as root.
function stepsOf(answered: string): readonly (readonly [unknown, boolean])[] {
    const read: unknown = JSON.parse(answered);
    const steps: readonly unknown[] = isRecord(read) && Array.isArray(read.steps) ? read.steps : [];
    return steps.map((step) =>
        isRecord(step) ? ([step.does, step.root === true] as const) : (['', false] as const),
    );
}

describe('planned', () => {
    afterEach(settled);

    test('a plan says the steps an install would carry, the refresh of the lists first, and runs none of them', async () => {
        // Given - dev, which holds git, the owner's, and whose archive holds tool, tool-data and git at 1.0
        const { dev, root, shelf } = bench();

        // When - the install of tool is planned
        const told = await dev.command(...planning('tool'));
        const record = await recordOf(shelf, context, 'tool');

        // Then - the refresh first, then each package at the version apt's archive holds, all as root; nothing ran as root, nothing was installed or recorded, and apt refreshed only the plan's own folder, as the user
        expect([told[0], told[2]]).toStrictEqual([0, '']);
        expect(stepsOf(told[1])).toStrictEqual([
            [
                "refresh the lists of apt: each version shown below was read from apt's archive when the plan was read, and one that moved since refuses the rest",
                true,
            ],
            ['install tool (1.0) with apt for tool', true],
            ['set tool-data to 1.0 with apt for tool, already on the machine', true],
            ['set git to 1.0 with apt for tool, already on the machine', true],
        ]);
        expect([
            root.asked,
            dev.ran.filter((line) => line.startsWith('apt-get ') || line.startsWith('/bin/sh ')),
            record,
        ]).toStrictEqual([
            [],
            [archiveRead.update, simulating('tool=1.0', 'tool-data=1.0', 'git=1.0')],
            undefined,
        ]);
    });

    test('a plan is the plan its install then carries, step for step', async () => {
        // Given - dev, and the plan of tool read first
        const { dev } = bench();
        const shown = await dev.command(...planning('tool'));

        // When - tool is installed on the owner's word
        const carried = await dev.command(...installing('tool'));

        // Then - the install ran exactly the steps the plan showed, in their order
        expect([carried[0], carried[2]]).toStrictEqual([0, '']);
        expect(stepsOf(carried[1])).toStrictEqual(stepsOf(shown[1]));
    });

    test('a plan names its steps by a digest, which another plugin or another version never shares', async () => {
        // Given - dev, and the plans of tool and of plain read
        const { dev } = bench();
        const tool = digestOf(await dev.command(...planning('tool')));
        const plain = digestOf(await dev.command(...planning('plain')));

        // When - the archive moves tool to 1.1, and its plan is read again
        archivedAt(dev, '1.1', 'tool');
        const moved = digestOf(await dev.command(...planning('tool')));

        // Then - each digest is one, and none is another's
        expect([/^[0-9a-f]{16}$/u.test(tool), new Set([tool, plain, moved]).size]).toStrictEqual([
            true,
            3,
        ]);
    });

    test('an install handed the digest of the plan shown carries that plan', async () => {
        // Given - dev, and the plan of tool shown
        const { dev, root } = bench();
        const shown = await dev.command(...planning('tool'));

        // When - tool is installed on the owner's word, handed the digest of that plan
        const carried = await dev.command(...seeing(digestOf(shown), 'tool'));

        // Then - it ran the very steps shown, root asked once
        expect([carried[0], carried[2], root.asked.length]).toStrictEqual([0, '', 1]);
        expect(stepsOf(carried[1])).toStrictEqual(stepsOf(shown[1]));
    });

    test('an install whose version moved since the plan shown is refused before root is asked and before anything runs', async () => {
        // Given - dev, the plan of tool shown at 1.0, then the archive moving tool to 1.1 as a refresh of its lists would
        const { dev, root, shelf } = bench();
        const shown = digestOf(await dev.command(...planning('tool')));
        archivedAt(dev, '1.1', 'tool');

        // When - tool is installed on the owner's word, handed the digest of the plan he read
        const told = await dev.command(...seeing(shown, 'tool'));
        const record = await recordOf(shelf, context, 'tool');

        // Then - refused as a plan that changed, naming the digest he read; root never asked, nothing ran or recorded, apt run only on the folders of the two plans read
        expect([
            told[0],
            told[1],
            told[2].startsWith(`plugins.plan-changed: ${shown}`),
        ]).toStrictEqual([2, '', true]);
        expect([
            root.asked,
            dev.ran.filter((line) => line.startsWith('apt-get ') || line.startsWith('/bin/sh ')),
            record,
        ]).toStrictEqual([
            [],
            [
                archiveRead.update,
                simulating('tool=1.0', 'tool-data=1.0', 'git=1.0'),
                archiveRead.update,
                simulating('tool=1.1', 'tool-data=1.0', 'git=1.0'),
            ],
            undefined,
        ]);
    });

    test('an install handed a digest that names no plan of it is refused before anything runs', async () => {
        // Given - dev, and the plan of plain shown
        const { dev, root } = bench();
        const plain = digestOf(await dev.command(...planning('plain')));

        // When - tool is installed handed the digest of plain's plan
        const told = await dev.command(...seeing(plain, 'tool'));

        // Then - refused before root is asked
        expect([told[0], told[2].startsWith('plugins.plan-changed'), root.asked]).toStrictEqual([
            2,
            true,
            [],
        ]);
    });

    test('a reviewed file cannot change or disappear before the install', async () => {
        // Given - a local installer reviewed on a fresh machine
        const { dev, root, shelf } = bench();
        const path = 'script/scripts/install.sh';
        const inline = root.library.get('script') ?? '';
        root.library.set('script', inline.replace('run: install-it', 'from: scripts/install.sh'));
        root.files.set(path, 'install-it\n');
        const shown = await dev.command(...planning('script'));
        const digest = digestOf(shown);

        // When - just the last newline changes, then the file disappears
        root.files.set(path, 'install-it');
        const changed = await dev.command(...seeing(digest, 'script'));
        root.files.delete(path);
        const missing = await dev.command(...seeing(digest, 'script'));

        // Then - both fail before execution or recording and the plan shows what was reviewed
        expect(changed).toStrictEqual([2, '', `plugins.plan-changed: ${digest}`]);
        expect(missing[2]).toContain(
            'plugins.unfit: script: cannot read installer "scripts/install.sh"',
        );
        expect([
            root.asked,
            dev.ran.includes('/bin/sh -c install-it'),
            await recordOf(shelf, context, 'script'),
        ]).toStrictEqual([[], false, undefined]);
        expect(stepsOf(shown[1])[0]?.[0]).toMatch(
            /scripts\/install\.sh.*sha256:[0-9a-f]{64}:\n\+install-it$/u,
        );
    });

    test.each(['inline', 'file'])(
        'plugins install --seen refuses an edited %s script after plugins plan and runs neither command',
        async (kind) => {
            // Given - the plan for the original command, with both commands available to run
            const { dev, root, shelf } = bench();
            const inline = root.library.get('script') ?? '';
            const from = inline.replace('run: install-it', 'from: scripts/install.sh');
            function set(command: string): void {
                const text = kind === 'file' ? from : inline.replace('install-it', command);
                root.library.set('script', text);
                if (kind === 'file') {
                    root.files.set('script/scripts/install.sh', command);
                }
            }
            set('install-it');
            dev.answer('', 0, '/bin/sh', '-c', 'different');
            const digest = digestOf(await dev.command(...planning('script')));
            expect(digest).toHaveLength(16);

            // When - only the installer text changes after review
            set('different');
            const result = await dev.command(...seeing(digest, 'script'));

            // Then - no installer ran, no administrator was asked and no record was started
            expect(result).toStrictEqual([2, '', `plugins.plan-changed: ${digest}`]);
            expect([
                dev.ran.filter((line) => /^\/bin\/sh -c (?:different|install-it)$/u.test(line)),
                root.asked,
                await recordOf(shelf, context, 'script'),
            ]).toStrictEqual([[], [], undefined]);
        },
    );

    test('the administrator runs the exact reviewed bytes even if the file changes during authorization', async () => {
        // Given - a script that changes after the plan comparison
        const { dev, root, shelf } = bench();
        const path = 'script/scripts/install.sh';
        const body = "set -eu\nprintf 'café'\n";
        root.library.set(
            'script',
            (root.library.get('script') ?? '').replace(
                'run: install-it',
                'sudo: true\n              from: scripts/install.sh',
            ),
        );
        root.files.set(path, body);
        const shown = await dev.command(...planning('script'));
        root.authorizing = () => {
            root.files.set(path, 'different');
        };

        // Then - the command authorized, executed and recorded is the one the plan described
        const carried = await dev.command(...seeing(digestOf(shown), 'script'));
        expect([carried[0], carried[2]]).toStrictEqual([0, '']);
        const command = [`/bin/sh -c ${body}`];
        expect([root.asked, root.ran]).toStrictEqual([[command], command]);
        const recorded = await recordOf(shelf, context, 'script');
        expect(recorded?.names).toStrictEqual([body]);
        expect(shown[1]).toContain(recorded?.source ?? 'missing source');
        expect(stepsOf(carried[1])).toStrictEqual(stepsOf(shown[1]));
    });

    test('a plan of a script says it cannot say its writes, and runs nothing', async () => {
        // Given - dev, and the plugin that installs by a script of its own
        const { dev } = bench();

        // When - its install is planned
        const told = await dev.command(...planning('script'));

        // Then - its one step says why its writes are unknown, and the script never ran
        expect([told[0], told[2]]).toStrictEqual([0, '']);
        expect(told[1]).toContain('"unknown":"it runs a script, whose writes are not declared"');
        expect(dev.ran).not.toContain('/bin/sh -c install-it');
    });

    test('a plan of a fetched script names its address and the plugin sum, reads the script once, and runs nothing of it', async () => {
        // Given - dev, the plugin that fetches its script, and the body its address serves
        const { dev, root } = bench();
        root.library.set('fetched', fetchedPlugin);
        serve(dev, 'echo fetched-body');

        // When - its install is planned
        const told = await dev.command(...planning('fetched'));

        // Then - its one step names the address it is fetched from at the install and the plugin's sum; it was read once and never run, nothing as root
        expect([told[0], told[2]]).toStrictEqual([0, '']);
        const named =
            /^run the install script of fetched, fetched from https:\/\/get\.example\/install\.sh as the install runs, of the plugin sha256:[0-9a-f]{64}$/u;
        expect(stepsOf(told[1]).map(([does]) => named.test(String(does)))).toStrictEqual([true]);
        expect([
            dev.ran.filter((line) => line.startsWith('curl ')).length,
            dev.ran.some((line) => line.includes('fetched-body')),
            root.asked,
        ]).toStrictEqual([1, false, []]);
    });

    test('an install handed the digest of a fetched script plan fetches the script as it runs, and runs the plan shown', async () => {
        // Given - dev, the plugin that fetches its script, its plan shown
        const { dev, root } = bench();
        root.library.set('fetched', fetchedPlugin);
        serve(dev, 'echo fetched-body');
        const shown = await dev.command(...planning('fetched'));

        // When - it is installed on the owner's word, handed the digest of that plan
        const carried = await dev.command(...seeing(digestOf(shown), 'fetched'));

        // Then - the very steps shown ran, the script fetched once by the plan and once by the install, and run as fetched
        expect([carried[0], carried[2]]).toStrictEqual([0, '']);
        expect(stepsOf(carried[1])).toStrictEqual(stepsOf(shown[1]));
        expect([
            dev.ran.filter((line) => line.startsWith('curl ')).length,
            dev.ran.includes('/bin/sh -c echo fetched-body'),
        ]).toStrictEqual([2, true]);
    });

    test('a bare name one source alone holds is that plugin, for the plan and the install alike (LA-L8 F4)', async () => {
        // Given - dev, and a Library whose source @lab alone holds a plugin named viewer
        const { dev, root, shelf } = bench();
        root.library.set('@lab/viewer', root.library.get('tool') ?? '');

        // When - viewer is planned, then installed, by its bare name
        const shown = await dev.command(...planning('viewer'));
        const carried = await dev.command(...seeing(digestOf(shown), 'viewer'));
        const record = await recordOf(shelf, context, '@lab/viewer');

        // Then - both read @lab/viewer: the plan its steps, the install its record
        expect([shown[0], shown[2], carried[0], carried[2]]).toStrictEqual([0, '', 0, '']);
        expect(stepsOf(shown[1]).at(-1)).toStrictEqual([
            'set git to 1.0 with apt for @lab/viewer, already on the machine',
            true,
        ]);
        expect(record?.plugin).toBe('@lab/viewer');
    });

    test('a bare name one installed record alone holds is that plugin, for an update, a move and a removal alike (LA-L9 read finding 3)', async () => {
        // Given - dev, which carries @lab/viewer, installed by its bare name
        const { dev, root, shelf } = bench();
        root.library.set('@lab/viewer', root.library.get('tool') ?? '');
        const shown = await dev.command(...planning('viewer'));
        await dev.command(...seeing(digestOf(shown), 'viewer'));
        await shelf.aged(context);

        // When - viewer is updated, moved, then removed, by its bare name
        const askedBefore = root.asked.length;
        const updated = await dev.command(...updating('viewer'));
        const upgraded = root.asked.length > askedBefore;
        const moved = await dev.command('plugins', 'move', '--on', 'dev', 'viewer', '--to', 'apt');
        simulates(dev, 'tool');
        const removed = await dev.command(...removal('viewer'));
        const record = await recordOf(shelf, context, '@lab/viewer');

        // Then - none was refused as not installed, the update ran as root, and the removal took the record
        expect(
            [updated, moved, removed].map((told) => told[2].startsWith('plugins.not-installed')),
        ).toStrictEqual([false, false, false]);
        expect([updated[0], updated[2], upgraded]).toStrictEqual([0, '', true]);
        expect([removed[0], removed[2], record]).toStrictEqual([0, '', undefined]);
    });

    test('an install and an update last: the engine runs each as an operation the tray and its machine draw (LA-L8 F3)', () => {
        // Given - the declarations of both

        // Then - each lasts as an operation
        expect([installOf.lasts, update.lasts]).toStrictEqual(['operation', 'operation']);
    });

    test('a bare name two sources hold is refused as no plugin of the Library, naming nothing for the owner to guess', async () => {
        // Given - dev, and a Library whose sources @lab and @kit each hold a plugin named viewer
        const { dev, root } = bench();
        root.library.set('@lab/viewer', root.library.get('plain') ?? '');
        root.library.set('@kit/viewer', root.library.get('plain') ?? '');

        // When - viewer is planned by its bare name
        const told = await dev.command(...planning('viewer'));
        expect(told[2]).toContain('@kit/viewer, @lab/viewer');
        const typo = await dev.command(...planning('@kit/viwer'));
        expect(typo[2]).toContain('Did you mean @kit/viewer');
        const answer = await dev.served({
            call: 'plugins.show',
            input: { machine: 'dev', plugin: '@kit/viwer' },
        });
        expect(answer).toContain('"repair":"try @kit/viewer');

        // Then - refused before anything is read of the machine's lists
        expect([told[0], told[1], told[2].startsWith('plugins.unknown: viewer')]).toStrictEqual([
            2,
            '',
            true,
        ]);
    });

    test('a plan of a plugin the Library does not hold is refused as the install is', async () => {
        // Given - dev
        const { dev } = bench();

        // When - a plugin no source holds is planned
        const told = await dev.command(...planning('nowhere'));

        // Then - refused before anything is read of the machine's lists
        expect([told[0], told[1], told[2].startsWith('plugins.unknown')]).toStrictEqual([
            2,
            '',
            true,
        ]);
    });
});
