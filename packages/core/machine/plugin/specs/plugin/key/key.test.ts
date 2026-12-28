import { settled } from '@spwn/test/double';

import { Witness, witnessed } from '../../../../../engine/host/told.ts';
import type { Admin, Authorized } from '../../../../../engine/system/contract/root.ts';
import type { Carried, Prepared } from '../../../../../extension/key.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    archiveRead,
    bench,
    parsed,
    recordOf,
    requiring,
    simulates,
    simulating,
} from '../../../__tests__/plugin/bench.ts';
import type { Bench } from '../../../__tests__/plugin/bench.ts';

const context = background();

type Applied = readonly [Prepared, readonly Carried[], Error | undefined];

function errorOf(thrown: unknown): Error {
    return thrown instanceof Error ? thrown : new Error(String(thrown));
}

// value: the admin steps of a plan, each with its exact command, as the Machinefile asks the rights for them.
function adminOf(prepared: Prepared): readonly Admin[] {
    return [...prepared.steps, ...prepared.removes.flatMap((removal) => removal.steps)]
        .filter((step) => step.root())
        .map((step) => {
            const [program = '', ...args] = step.run();
            return { command: { args, program }, does: step.does() };
        });
}

// value: the key `plugins` as a Machinefile carries it out: one plan prepared, the rights asked once for every admin
// step of it, then the act it prepared, handed that one authorization, on the owner's word, or with no word, as the
// night carries it.
async function applied(
    benched: Bench,
    wanted: string,
    gone: readonly string[] = [],
    word = true,
): Promise<Applied> {
    const { dev, part, root } = benched;
    const key = (part.keys ?? []).find((one) => one.name === 'plugins');
    if (key?.prepare === undefined) {
        throw new Error('the brick gives no key `plugins` that carries out its own steps');
    }
    let prepared: Prepared;
    try {
        prepared = await key.prepare(context, dev, wanted, gone);
    } catch (error) {
        return [{ removes: [], steps: [] }, [], errorOf(error)];
    }
    const admin = adminOf(prepared);
    const authorized = admin.length > 0 ? await root.authorize(context, admin) : undefined;
    const [carried, failed] = await carriedWith(prepared, authorized, word);
    return [prepared, carried, failed];
}

// value: a prepared plan carried out on the owner's word, or with none, its admin steps through the one authorization
// asked.
async function carriedWith(
    prepared: Prepared,
    authorized: Authorized | undefined,
    word = true,
): Promise<Awaited<ReturnType<NonNullable<Prepared['carry']>>>> {
    const carried = await prepared.carry?.(word ? given(context) : context, async (ran, step) => {
        const [program = '', ...args] = step.run();
        if (authorized === undefined) {
            throw new Error('no authorization was asked for an admin step');
        }
        const done = await authorized.run(ran, { args, program });
        return { exit: done.exit, output: done.output };
    });
    return carried ?? [[], undefined];
}

describe('key', () => {
    afterEach(settled);

    test('testTheKeyInstallsThroughThePathOfAnInstall: the record is written before the manager runs, root is asked once, by the Machinefile', async () => {
        // Given - dev and the brick's key
        const benched = bench();
        const { root, shelf } = benched;

        root.hold('tool-data', false);

        // When - the key is applied for tool, then again
        const [prepared, carried, failed] = await applied(benched, '["tool"]');
        const after = await recordOf(shelf, context, 'tool');
        const [again, , againFailed] = await applied(benched, '["tool"]');

        // Then - the refresh of apt's lists and three steps planned and carried, root asked once, the record written before and after, then nothing
        expect([
            failed,
            prepared.steps.length,
            prepared.steps[0]?.run(),
            carried.length,
            carried[0]?.does === prepared.steps[0]?.does(),
            root.seen.length,
        ]).toStrictEqual([undefined, 4, ['apt-get', 'update', '-qq'], 4, true, 1]);
        expect([
            parsed(root.first?.get('tool on dev'))?.added,
            after?.added,
            after?.source.startsWith('sha256:'),
        ]).toStrictEqual([[], ['tool', 'tool-data'], true]);
        expect([againFailed, again.steps.length]).toStrictEqual([undefined, 0]);
    });

    test('a plugin whose file changed since its install is planned again by the key, each step marked with its new sum, and carried with no word it answers source-changed: nothing runs and its record stays byte for byte', async () => {
        // Given - tool applied, then its file changed in the Library
        const benched = bench();
        const { dev, root, shelf } = benched;
        await applied(benched, '["tool"]');
        root.library.set(
            'tool',
            `${root.library.get('tool') ?? ''}permissions: [full-disk-access]\n`,
        );
        const record = await recordOf(shelf, context, 'tool');
        const [kept, old] = [JSON.stringify(record), record?.source ?? '?'];
        const [ran, apt] = [root.ran.length, dev.ran.length];

        // When - the key is carried with no word, as the night carries it
        const [prepared, carried, failed] = await applied(benched, '["tool"]', [], false);

        // Then - planned marked, refused before anything ran, and the record kept as it was
        expect([
            prepared.steps.length,
            prepared.steps
                .slice(1)
                .every((step) =>
                    step.does().includes('; changed since its install, its sum now sha256:'),
                ),
            prepared.steps.slice(1).some((step) => step.does().includes(old)),
            failed?.message,
            carried,
            root.ran.length - ran,
            dev.ran.slice(apt).filter((line) => line.startsWith('apt-get install')),
            JSON.stringify(await recordOf(shelf, context, 'tool')),
        ]).toStrictEqual([
            4,
            true,
            false,
            "plugins.source-changed: tool: it changed since its install, and its new steps run only on the word given to the day's apply of the plan that shows it, which the night never gives",
            [],
            0,
            [],
            kept,
        ]);
    });

    test("a plugin whose file changed since its install is carried on a person's word: its steps run, its record holds the new sum, and the next plan of the key is empty", async () => {
        // Given - tool applied, then its file changed in the Library
        const benched = bench();
        const { root, shelf } = benched;
        await applied(benched, '["tool"]');
        const first = await recordOf(shelf, context, 'tool');
        root.library.set(
            'tool',
            `${root.library.get('tool') ?? ''}permissions: [full-disk-access]\n`,
        );
        const ran = root.ran.length;

        // When - the key is carried on a person's word, then planned again
        const [prepared, carried, failed] = await applied(benched, '["tool"]');
        const second = await recordOf(shelf, context, 'tool');
        const [old, now] = [first?.source, second?.source];
        const [again, , againFailed] = await applied(benched, '["tool"]');

        // Then - every step ran, the record holds the sum the steps were marked with, and nothing is left to plan
        expect([
            failed,
            carried.length,
            root.ran.length - ran,
            now === old,
            prepared.steps
                .slice(1)
                .every((step) => step.does().endsWith(`its sum now ${now ?? '?'}`)),
            againFailed,
            again.steps.length,
        ]).toStrictEqual([undefined, 4, 4, false, true, undefined, 0]);
    });

    test('a plugin whose way changed is still refused by the key, word given or not, and the refusal names the exact command that confirms it', async () => {
        // Given - tool applied by apt, then its file installs it by a script
        const benched = bench();
        const { root } = benched;
        await applied(benched, '["tool"]');
        root.library.set(
            'tool',
            "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        script:\n            - run: install-it\n              installed-if: { path: ~/.it }\n",
        );
        const ran = root.ran.length;

        // When - the key is carried on a person's word, then with none
        const worded = await applied(benched, '["tool"]');
        const unworded = await applied(benched, '["tool"]', [], false);

        // Then - both refused whole before anything ran, naming the command
        const said =
            'plugins.source-changed: tool: it now installs by script; run `spwn-next plugins install tool --on dev --confirm tool`';
        expect([worded[2]?.message, unworded[2]?.message, root.ran.length - ran]).toStrictEqual([
            said,
            said,
            0,
        ]);
    });

    test('testTheKeyTakesBackOnlyWhatTheInstallRecordHolds: only a recorded plugin, only what it added, and never one the file still wants requires', async () => {
        // Given - tool applied, plain held by another program, and a plugin that requires tool
        const benched = bench();
        const { dev, root, shelf } = benched;
        root.library.set('needs-tool', requiring('tool'));
        root.hold('plain', true);
        simulates(dev, 'tool');
        await applied(benched, '["tool"]');

        // When - the file wants what requires tool while tool is gone, then wants nothing with tool and plain gone
        const [kept, , keptFailed] = await applied(benched, '["needs-tool"]', ['tool']);
        const [prepared, , failed] = await applied(benched, '[]', ['tool', 'plain']);
        const record = await recordOf(shelf, context, 'tool');

        // Then - tool is kept while required, then taken back alone; git and plain stay, and the record is gone
        expect([
            keptFailed,
            kept.removes,
            failed,
            prepared.removes.map((one) => one.item),
        ]).toStrictEqual([undefined, [], undefined, ['tool']]);
        expect([
            root.asked.at(-1),
            root.held.get('git'),
            root.held.get('plain'),
            record,
        ]).toStrictEqual([['apt-get remove -y -qq tool'], true, true, undefined]);
    });

    test.each([
        [
            'at another version',
            'Package: tool\nVersion: 9.9\n',
            0,
            'apt holds "tool" at 9.9, not at the 1.0 the plan showed',
        ],
        [
            'as no package of that name, as it answers a pattern',
            'Package: tool-ng\nVersion: 1.0\n',
            0,
            'apt holds no package named exactly "tool"',
        ],
        [
            'as no package',
            'E: No packages found\n',
            100,
            'apt holds no package named exactly "tool"',
        ],
    ])(
        'a package its manager holds %s once the plan was shown refuses the carry after the refresh of the lists, before its first install: nothing is recorded or installed',
        async (_what, answer, exit, said) => {
            // Given - the plan of the key prepared for tool, apt holding tool at 1.0, then its lists refreshed
            const benched = bench();
            const { dev, part, root, shelf } = benched;
            const key = (part.keys ?? []).find((one) => one.name === 'plugins');
            const prepared = await key?.prepare?.(context, dev, '["tool"]', []);
            if (prepared === undefined) {
                throw new Error('the brick gives no key `plugins` that carries out its own steps');
            }
            const authorized = await root.authorize(context, adminOf(prepared));
            root.refreshing = () => {
                dev.answer(answer, exit, 'apt-cache', 'show', '--no-all-versions', 'tool');
            };

            // When - the plan shown is carried out on the owner's word
            const [carried, failed] = await carriedWith(prepared, authorized);
            const record = await recordOf(shelf, context, 'tool');

            // Then - refused by name after the refresh alone: no record begun, nothing installed
            expect([
                prepared.steps[1]?.does(),
                failed?.message,
                carried.length,
                root.ran,
                record,
            ]).toStrictEqual([
                'install tool (1.0) with apt for tool',
                `plugins.no-such-package: tool: ${said}`,
                1,
                ['apt-get update -qq'],
                undefined,
            ]);
        },
    );

    test("the plan of the key, as a plan or a diff reads it, refreshes nothing of the machine and asks no root: it shows the refresh as its first step and the versions apt's archive holds", async () => {
        // Given - dev and the brick's key
        const { dev, part, root } = bench();
        const key = (part.keys ?? []).find((one) => one.name === 'plugins');

        // When - the plan of tool is read, and never carried
        const prepared = await key?.prepare?.(context, dev, '["tool"]', []);

        // Then - the refresh is shown first, as root; nothing ran as root, and apt refreshed only the plan's own folder, as the user
        expect([
            prepared?.steps.map((step) => [step.run().join(' '), step.root()]),
            root.machines,
            root.ran,
            dev.ran.filter((line) => line.includes('apt-get ')),
        ]).toStrictEqual([
            [
                ['apt-get update -qq', true],
                ['/usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove tool=1.0', true],
                ['/usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove tool-data=1.0', true],
                ['/usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove git=1.0', true],
            ],
            [],
            [],
            [archiveRead.update, simulating('tool=1.0', 'tool-data=1.0', 'git=1.0')],
        ]);
    });

    // invariant: a preview covers the plan of a machine by the plugin and the name of each step, and an apply is timed by
    // them: both read them of the witness, by the very step.
    test('each step the key hands a plan is the one its witness was told the plugin and the name of', async () => {
        // Given - dev, the brick's key, and a witness of the plan
        const { dev, part } = bench();
        const key = (part.keys ?? []).find((one) => one.name === 'plugins');
        const witness = new Witness();

        // When - the plan of tool is read under it
        const prepared = await key?.prepare?.(witnessed(context, witness), dev, '["tool"]', []);

        // Then - each install is known by its plugin and its name, and the refresh is of no plugin
        expect(
            prepared?.steps.map((step) => [witness.owner(step), witness.asked(step)?.name]),
        ).toStrictEqual([
            [undefined, undefined],
            ['tool', 'tool'],
            ['tool', 'tool-data'],
            ['tool', 'git'],
        ]);
    });

    test('a package its manager still holds at the version the plan showed is carried out as shown', async () => {
        // Given - the plan of the key prepared for tool, apt asked again and answering as before
        const benched = bench();
        const { dev, part, root } = benched;
        const key = (part.keys ?? []).find((one) => one.name === 'plugins');
        const prepared = await key?.prepare?.(context, dev, '["tool"]', []);
        if (prepared === undefined) {
            throw new Error('the brick gives no key `plugins` that carries out its own steps');
        }
        const authorized = await root.authorize(context, adminOf(prepared));
        const asked = dev.ran.filter((line) => line.startsWith('apt-cache show')).length;

        // When - the plan is carried out on the owner's word
        const [carried, failed] = await carriedWith(prepared, authorized);

        // Then - apt was asked again for each name after the refresh, and the refresh and the three steps ran as root
        expect([
            failed,
            dev.ran.filter((line) => line.startsWith('apt-cache show')).length - asked,
            carried.length,
            root.ran.length,
        ]).toStrictEqual([undefined, 3, 4, 4]);
    });

    test('the key names the items a document lists as the plugins it names, so a removal is bounded by them alone', () => {
        // Given - the brick's key `plugins`
        const key = (bench().part.keys ?? []).find((one) => one.name === 'plugins');

        // When - the items of a document of two plugins, and of an empty one, are asked
        const items = [key?.items?.('["tool","git"]'), key?.items?.('[]')];

        // Then - each plugin it lists, by its name, and none
        expect(items).toStrictEqual([['tool', 'git'], []]);
    });
});
