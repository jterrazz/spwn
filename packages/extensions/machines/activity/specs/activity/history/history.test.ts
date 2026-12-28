import { background, newMachine } from '@spwn/core/engine/extensiontest';
import type { Extension } from '@spwn/core/extension';
import { settled } from '@spwn/test/double';

import { at, failure, stamp } from '../../../__tests__/activity/clock.ts';
import { fake } from '../../../__tests__/activity/fake.adapter.ts';
import type { Whole } from '../../../__tests__/activity/meter.ts';
import { configuration, samples } from '../../../contract/activity.ts';
import { activity } from '../../../extension.ts';
import { brief, overloaded, read, Work } from '../../../internal/application/work.ts';
import type { Reading } from '../../../internal/domain/reading.ts';

const configured: Extension = {
    configuration,
    histories: [
        {
            description: "The samples of a machine's activity, the newest last.",
            keeps: 4,
            name: samples,
        },
    ],
    name: 'activity',
    summary: 'See how hard a machine works.',
};

function reading(busy: number): Whole {
    return {
        busy,
        cores: 4,
        disk: { total: 4, used: 3 },
        memory: { total: 2, used: 1 },
        received: 0,
        system: 'linux',
        written: 0,
    };
}

const beats = [
    [0, 20],
    [5, 99],
    [10, 95],
    [20, 96],
    [29, 99],
    [30, 97],
    [40, 120],
] as const;

describe('history', () => {
    afterEach(settled);

    test('concurrent beats share one sample per machine', async () => {
        // Given - two requests arrive before the first history read answers
        const dev = newMachine('dev', configured);
        const lab = newMachine('lab', configured);
        let reads = 0;
        const work = new Work({
            read: async () => {
                reads += 1;
                return await Promise.resolve(reading(20));
            },
        });
        await Promise.all(
            [dev, dev, lab].map(async (machine) => {
                await work.sample(background(), machine, at(0));
            }),
        );

        // Then - each machine took one reading and kept one sample
        const history = await read(background(), dev, { span: null });
        expect([reads, history.samples.length]).toStrictEqual([2, 1]);
        expect([history.cores, history.samples[0]?.cores]).toStrictEqual([4, 4]);
    });

    test('a machine that did not say its disk is sampled with the rest and why, and the page still says how busy it is', async () => {
        // Given - a meter that read all of a machine but its disk
        const { cores, memory, received, system, written } = reading(40);
        const rest = { busy: 40, cores, memory, received, system, written };
        const why = '`df -Pk /` answered exit 1';
        const work = new Work(fake(new Map([['dev', { ...rest, missing: [why] }]])));
        const dev = newMachine('dev', configured);

        // When - it is sampled
        await work.sample(background(), dev, at(0));
        const shown = await read(background(), dev, { span: null });

        // Then - the sample holds every other part, and no size of a disk
        expect(shown.samples).toStrictEqual([{ ...rest, at: stamp(0), unread: why }]);
        expect([shown.now, shown.disk, await brief(background(), dev)]).toStrictEqual([
            40,
            undefined,
            '40% busy',
        ]);
    });

    test('testTheSamplerTheCheckAndTheBriefReadTheSameHistory: the sampler follows the seconds its configuration names, the history keeps no more than it declares, and the check and the line read what it kept', async () => {
        // Given - a history that keeps four, a sampler that waits ten seconds, and a meter held in memory
        const meter = new Map<string, Reading>();
        const work = new Work(fake(meter));
        const dev = newMachine('dev', configured).configure('every', '10');
        const context = background();
        const before = await brief(context, dev);

        // When - seven beats say how busy it is
        for (const [second, busy] of beats) {
            meter.set('dev', reading(busy));
            await work.sample(context, dev, at(second));
        }
        const shown = await read(context, dev, { span: null });
        const found = await overloaded(context, dev);
        const lenient = await overloaded(context, dev.configure('overloaded', '96'));
        const raised = await read(context, dev, { span: '1h' });
        const line = await brief(context, dev);

        // Then - five of seven were due and four are kept, the check finds three in a row over the limit, and the line says the peak
        expect(before).toBe('not sampled yet');
        expect([
            shown.samples.map((one) => one.busy),
            shown.now,
            shown.peak,
            shown.mean,
        ]).toStrictEqual([[95, 96, 97, 120], 120, 120, 102]);
        expect(shown.samples.map((one) => one.at)).toStrictEqual([10, 20, 30, 40].map(stamp));
        expect([shown, raised].map((one) => [one.overloaded, one.limit])).toStrictEqual([
            [true, 90],
            [false, 96],
        ]);
        expect([found, lenient, line]).toStrictEqual([
            [
                {
                    repair: 'run `spwn-next activity show --on dev`, then stop what works too hard on it',
                    says: 'dev is overloaded: its last 3 samples keep more than 90% of its processors busy',
                },
            ],
            [],
            'fully busy, with 1.2 times the work its processors can do',
        ]);
    });

    test('testTheSamplerTheCheckAndTheBriefReadTheSameHistory: a machine that says nothing leaves a gap the line and the check read as such, and a flat line names no peak', async () => {
        // Given - a history of one machine read, then a machine that says nothing
        const meter = new Map<string, Reading>([['dev', reading(97)]]);
        const work = new Work(fake(meter));
        const dev = newMachine('dev', configured).configure('every', '10');
        const context = background();
        for (const second of [0, 10, 20]) {
            await work.sample(context, dev, at(second));
        }
        meter.delete('dev');

        // When - it is sampled again, and read
        const gap = await failure(async () => {
            await work.sample(context, dev, at(60));
        });
        const gapLine = await brief(context, dev);
        const afterGap = await overloaded(context, dev);
        const gapRead = await read(context, dev, { span: null });
        const flat = newMachine('flat', configured);
        meter.set('flat', reading(40));
        await work.sample(context, flat, at(0));
        await work.sample(context, flat, at(60));
        const flatLine = await brief(context, flat);
        const calmed = newMachine('calmed', configured);
        for (const [second, busy] of [
            [0, 1081],
            [60, 40],
        ] as const) {
            meter.set('calmed', reading(busy));
            await work.sample(context, calmed, at(second));
        }
        const calmLine = await brief(context, calmed);

        // Then - the gap says why, breaks the streak, leaves no verdict, and a flat line names no peak
        expect([gap, gapLine, afterGap]).toStrictEqual([
            'the machine says nothing of its work',
            'not read: the machine says nothing of its work',
            [],
        ]);
        expect([gapRead.overloaded, gapRead.limit]).toStrictEqual([undefined, 90]);
        expect([flatLine, calmLine]).toStrictEqual([
            '40% busy',
            '40% busy, fully busy at its peak',
        ]);
    });

    test('testAGapKeepsNoSecretOfWhy: the gap a machine leaves keeps why it was not read screened, so its words and the line that reads them hold no secret a tool wrote', async () => {
        // Given - a meter that refuses with a token in its words
        const token = `ghp_${'A1b2C3d4E5'.repeat(4)}`;
        const work = new Work({
            read: async () => {
                await Promise.resolve();
                throw new Error(`the registry refused ${token}`);
            },
        });
        const context = background();
        const dev = newMachine('dev', activity());

        // When - the machine is sampled, then read
        const sampled = await failure(async () => {
            await work.sample(context, dev, at(0));
        });
        const shown = await read(context, dev, { span: null });
        const line = await brief(context, dev);

        // Then - the gap and the line hold no token
        expect([
            sampled.includes('the registry refused'),
            shown.samples.map((one) => one.unread),
        ]).toStrictEqual([true, ['the registry refused withheld']]);
        expect(line).not.toContain(token);
    });
});
