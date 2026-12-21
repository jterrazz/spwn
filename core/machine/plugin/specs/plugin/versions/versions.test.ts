import { settled } from '@spwn/test/double';

import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { recordOf } from '../__setup__/bench.ts';
import { holding } from '../__setup__/keyed.ts';
import { inWorld } from '../__setup__/store.ts';

const context = background();

// value: a tool apt installs as two packages.
const tool =
    "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool, tool-data]\n";

// value: an Ubuntu of the world beside the store, with the tool.
function world(): ReturnType<typeof inWorld> {
    return inWorld('linux', { beside: new Map([['@fleet/tool', tool]]), store: true });
}

function installing(): readonly string[] {
    return ['plugins', 'install', '--on', 'dev', '@fleet/tool', '--confirm', '@fleet/tool'];
}

describe('versions', () => {
    afterEach(settled);

    test('an apply stopped before 82 apt installs offers every missing package again', async () => {
        // Given - the image holds one of the 82 libraries, and an earlier plugin fails
        const names = Array.from({ length: 82 }, (_, index) => `lib${index}`);
        const dev = holding(
            'linux',
            {
                '@fleet/first': tool.replace('[tool, tool-data]', '[first]'),
                '@fleet/libs': tool.replace('[tool, tool-data]', JSON.stringify(names)),
            },
            ['apt:lib0'],
        );
        const key = dev.part.keys?.find((one) => one.name === 'plugins');
        const prepare = async () =>
            await key?.prepare?.(context, dev, '["@fleet/first","@fleet/libs"]', []);
        const first = await prepare();
        const carry = async (plan: typeof first) =>
            await plan?.carry?.(
                given(context),
                async (ran, step) => await dev.run(ran, ...step.run()),
            );
        dev.fails.add('apt-get install -y -qq first');
        const failed = await carry(first);
        const partial = await recordOf(dev.shelf, context, '@fleet/libs');

        // When - the same file is planned again
        dev.fails.clear();
        const next = await prepare();
        const libraries = (plan: typeof first) =>
            plan?.steps
                .filter((step) => step.does().includes('@fleet/libs'))
                .map((step) => step.run().at(-1));

        // Then - only missing packages return, the image's library stays its own, and the third plan is empty
        expect(libraries(first)).toStrictEqual(names.map((name) => `${name}=1.0`));
        expect([
            failed?.[1] instanceof Error,
            partial?.begun,
            partial?.names,
            partial?.added,
        ]).toStrictEqual([true, true, ['lib0'], []]);
        expect(libraries(next)).toStrictEqual(names.slice(1).map((name) => `${name}=1.0`));
        const retried = await carry(next);
        const record = await recordOf(dev.shelf, context, '@fleet/libs');
        const last = await prepare();
        expect([retried?.[1], record?.begun, record?.added]).toStrictEqual([
            undefined,
            undefined,
            names.slice(1),
        ]);
        expect([names.filter((name) => !dev.held.has(`apt:${name}`)), last?.steps]).toStrictEqual([
            [],
            [],
        ]);
    });

    test('an entirely unstarted plugin can still own its first real install', async () => {
        // Given - the first step fails before any package of the second plugin is reached
        const dev = holding(
            'linux',
            {
                '@fleet/first': tool.replace('[tool, tool-data]', '[first]'),
                '@fleet/tool': tool,
            },
            [],
        );
        const key = dev.part.keys?.find((one) => one.name === 'plugins');
        const prepare = async () =>
            await key?.prepare?.(context, dev, '["@fleet/first","@fleet/tool"]', []);
        const first = await prepare();
        dev.fails.add('apt-get install -y -qq first');
        const failed = await first?.carry?.(
            given(context),
            async (ran, step) => await dev.run(ran, ...step.run()),
        );

        // When - a second run can reach both plugins
        dev.fails.clear();
        const retry = await prepare();
        const result = await retry?.carry?.(
            given(context),
            async (ran, step) => await dev.run(ran, ...step.run()),
        );
        const record = await recordOf(dev.shelf, context, '@fleet/tool');

        // Then - neither unstarted package was mistaken for one the owner had
        expect([failed?.[1] instanceof Error, result?.[1], record?.added]).toStrictEqual([
            true,
            undefined,
            ['tool', 'tool-data'],
        ]);
    });

    test('a retry keeps the package installed before a failure and finishes the other one', async () => {
        // Given - apt fails on the second of two packages
        const dev = world();
        dev.fails.add('apt-get install -y -qq tool-data');
        const [exit] = await dev.command(...installing());
        const partial = await recordOf(dev.shelf, context, '@fleet/tool');

        // When - the same plugin is installed again
        dev.fails.clear();
        dev.ran.splice(0);
        const [again] = await dev.command(...installing());
        const record = await recordOf(dev.shelf, context, '@fleet/tool');

        // Then - the first step stays recorded, and only the missing package runs
        expect(exit).not.toBe(0);
        expect([partial?.begun, partial?.added, partial?.versions]).toStrictEqual([
            true,
            ['tool'],
            [{ name: 'tool', version: '1.0' }],
        ]);
        expect(dev.ran.filter((line) => line.startsWith('apt-get install'))).toStrictEqual([
            'apt-get install -y -qq tool-data=1.0',
        ]);
        expect([again, record?.begun, record?.added]).toStrictEqual([
            0,
            undefined,
            ['tool', 'tool-data'],
        ]);
    });

    // invariant: an update writes in the record the version each name was updated to, read once the manager ran, and
    // keeps the rest of the record as it was (R1, the record's `versions` is the version read after the step ran).
    test('an update moves the version its record holds to the one apt updated it to', async () => {
        // Given - the tool installed at 1.0, then apt's archive holding it at 2.0
        const dev = world();
        await dev.command(...installing());
        dev.archive.set('tool', '2.0');
        dev.archive.set('tool-data', '2.0');

        // When - it is updated on the owner's word
        const [exit, , refused] = await dev.command(
            'plugins',
            'update',
            '--on',
            'dev',
            '@fleet/tool',
            '--confirm',
            '@fleet/tool',
        );
        const record = await recordOf(dev.shelf, context, '@fleet/tool');

        // Then - the record names both packages at 2.0, and nothing else of it moved
        expect([exit, refused]).toStrictEqual([0, '']);
        expect([record?.way, record?.names, record?.added, record?.versions]).toStrictEqual([
            'apt',
            ['tool', 'tool-data'],
            ['tool', 'tool-data'],
            [
                { name: 'tool', version: '2.0' },
                { name: 'tool-data', version: '2.0' },
            ],
        ]);
    });

    // invariant: a step that fails writes no version: a name the machine no longer holds keeps none, and one it still
    // holds keeps the version its record read after the step that last ran, never the one the failed plan named.
    test('after a failed update, a name the machine does not hold keeps no version, and one it holds keeps its own', async () => {
        // Given - the tool installed at 1.0, its first package then removed by hand, the archive at 2.0, and apt failing
        const dev = world();
        await dev.command(...installing());
        dev.held.delete('apt:tool');
        dev.archive.set('tool', '2.0');
        dev.archive.set('tool-data', '2.0');
        dev.fails.add('apt-get install');

        // When - it is updated
        const [exit] = await dev.command(
            'plugins',
            'update',
            '--on',
            'dev',
            '@fleet/tool',
            '--confirm',
            '@fleet/tool',
        );
        const record = await recordOf(dev.shelf, context, '@fleet/tool');

        // Then - refused by the failed step; the record keeps tool-data at the 1.0 read before, and tool at none
        expect(exit).not.toBe(0);
        expect([record?.begun, record?.versions]).toStrictEqual([
            undefined,
            [{ name: 'tool-data', version: '1.0' }],
        ]);
    });
});
