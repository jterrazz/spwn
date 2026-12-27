import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { hostOf } from '../aimed.ts';
import { ABSENT, line } from './bench.ts';
import { told } from './told.ts';

// value: the steps the engine says of a link planned, as the CLI's story holds them to its output.
const STEPS = readFileSync(
    new URL(
        '../../../../../../../cli/specs/stories/devices/link-planned-linux.spec.yaml',
        import.meta.url,
    ),
    'utf8',
)
    .split('steps\n')[1]
    ?.split('writes\n')[0]
    ?.split('\n')
    .map((step) => step.trim())
    .filter((step) => step !== '');

describe('aimed', () => {
    test("the host of a link is read in the engine's own plan of it, asked as a plan", async () => {
        // Given - the engine of the window
        const { engine, fleet } = told();

        // When - the host a name leads to is read, and the engine answers its plan
        const aimed = fleet.aimed('mini');
        const [asked] = engine.of('devices.link');
        asked?.tell(line({ answer: { steps: STEPS, writes: ['the address of mini'] } }));

        // Then - the host is named, and the ask carried no yes
        await expect(aimed).resolves.toStrictEqual({ host: 'mini.tail.example' });
        expect([asked?.input, asked?.word]).toStrictEqual([{ name: 'mini' }, { planned: true }]);
        expect(engine.of('devices.link')).toHaveLength(1);
    });

    test('a plan that names no host, or is no plan, names none', () => {
        // Given - plans of another wording, of another shape, and none
        const plans = [{ steps: ['connect to it'] }, { steps: [7] }, {}, undefined];

        // Then - none names a host
        expect(plans.map((plan) => hostOf(plan))).toStrictEqual(plans.map(() => undefined));
    });

    test('a link the engine refuses, does not say, or never answers says why and names no host', async () => {
        // Given - an engine that refuses, one that answers another shape, one that is closed, and one that is silent
        const says = [
            line({ failure: { code: 'device.unaimed', when: 'no host is set for mini' } }),
            line({ answer: {} }),
            ABSENT,
        ];
        const refused = await Promise.all(
            says.map(async (heard) => {
                const { engine, fleet } = told();
                const aimed = fleet.aimed('mini');
                engine.of('devices.link')[0]?.tell(heard);
                return await aimed;
            }),
        );
        const silent = told();
        const late = silent.fleet.aimed('mini');
        silent.timer.pass(32_000);

        // Then - each says its reason
        expect(refused).toStrictEqual([
            { said: 'no host is set for mini' },
            { said: 'the engine answered a link this desktop cannot read' },
            { said: 'no engine answers' },
        ]);
        await expect(late).resolves.toStrictEqual({ said: 'No response.' });
    });
});
