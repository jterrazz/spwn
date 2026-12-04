import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing, recordOf } from '../__setup__/bench.ts';

const context = background();

const planning = (...named: readonly string[]): readonly string[] => [
    'plugins',
    'plan',
    '--on',
    'dev',
    ...named,
];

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

        // Then - the refresh first, then each package at the version the lists stand at, all as root; nothing ran as root, nothing was refreshed, installed or recorded
        expect([told[0], told[2]]).toStrictEqual([0, '']);
        expect(stepsOf(told[1])).toStrictEqual([
            [
                'refresh the lists of apt: each version shown below was read from them as they stood, and one that moved since refuses the rest',
                true,
            ],
            ['install tool (1.0) with apt for tool', true],
            ['install tool-data (1.0) with apt for tool', true],
            ['install git (1.0) with apt for tool', true],
        ]);
        expect([
            root.asked,
            dev.ran.filter((line) => line.startsWith('apt-get ') || line.startsWith('sh ')),
            record,
        ]).toStrictEqual([[], [], undefined]);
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

    test('a plan of a script says it cannot say its writes, and runs nothing', async () => {
        // Given - dev, and the plugin that installs by a script of its own
        const { dev } = bench();

        // When - its install is planned
        const told = await dev.command(...planning('script'));

        // Then - its one step says why its writes are unknown, and the script never ran
        expect([told[0], told[2]]).toStrictEqual([0, '']);
        expect(told[1]).toContain('"unknown":"it runs a script, whose writes are not declared"');
        expect(dev.ran.includes('sh -c install-it')).toBe(false);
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
