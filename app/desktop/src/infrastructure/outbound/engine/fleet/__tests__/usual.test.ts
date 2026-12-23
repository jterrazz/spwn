import { describe, expect, test } from 'vitest';

import type { Call } from '../../../../../application/fleet/model.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import { heard, line } from './bench.ts';
import { told } from './told.ts';

type Ran = {
    readonly call?: string;
    readonly outcome?: string;
    readonly part?: string;
    readonly target?: string;
};

const DEV = 'domekitchen-linux';
const APPLY: Call = { inputs: { machines: ['m1'] }, name: 'machinefile.apply' };

const ran = (took: number, { call, outcome, part = 'whole', target }: Ran = {}) => ({
    actor: 'you',
    at: new Date(took).toISOString(),
    call: call ?? 'machinefile.apply',
    outcome: outcome ?? 'done',
    ...(part === '' ? {} : { part }),
    target: target ?? DEV,
    took,
});

function usual(lines: readonly object[], call = APPLY, part?: string) {
    const { engine, fleet } = told();
    heard(fleet.journal);
    engine.of('journal.show')[0]?.tell(line({ answer: { lines } }));
    const time = fleet.usual(call, part);
    return isUnserved(time) ? undefined : time;
}

describe('usual', () => {
    test('a time is said from three past runs of that act on that machine, and is their middle one', () => {
        // Given - runs of forty seconds to fifteen minutes
        const long = ran(900_000);

        // Then - two runs say nothing, three say the middle, and one very long run moves nothing
        expect(usual([ran(40_000), ran(50_000)])).toBeUndefined();
        expect(usual([ran(40_000), ran(50_000), long])).toBe(50_000);
    });

    test('a refused run, another act and another machine teach nothing', () => {
        // Given - two runs that count
        const two = [ran(40_000), ran(50_000)];

        // Then - none of them makes the third run
        expect(usual([...two, ran(60_000, { outcome: 'refused' })])).toBeUndefined();
        expect(usual([...two, ran(60_000, { call: 'machines.start' })])).toBeUndefined();
        expect(usual([...two, ran(60_000, { target: 'tmp-bench9' })])).toBeUndefined();
    });

    test('an update is timed by past updates of the same apps, whichever name each is given', () => {
        // Given - three updates of two apps, and three that do not say of what
        const update: Call = { inputs: { on: 'm1', plugin: '@spwn/jq' }, name: 'plugins.update' };
        const both = { call: 'plugins.update', part: '@spwn/gh,@spwn/jq' };
        const unsaid = { call: 'plugins.update', part: '' };
        const lines = [10_000, 11_000, 12_000].flatMap((took) => [
            ran(took, both),
            ran(9 * took, unsaid),
        ]);

        // Then - the two have their time, and neither one alone nor an unsaid one has any
        expect(usual(lines, update, 'jq,gh')).toBe(11_000);
        expect(usual(lines, update, 'jq')).toBeUndefined();
        expect(usual(lines, update)).toBeUndefined();
    });

    test('an apply is timed by its like alone, and a run that does not say its part counts for none', () => {
        // Given - three runs of one app alone, two of the whole, and three that do not say
        const jq = [ran(10_000), ran(11_000), ran(12_000)].map((one) => ({ ...one, part: 'jq' }));
        const lines = [
            ...jq,
            ran(40_000),
            ran(50_000),
            ...[20_000, 21_000, 22_000].map((took) => ran(took, { part: '' })),
        ];

        // Then - that app has its time, and neither the whole nor another app has one
        expect(usual(lines, APPLY, 'jq')).toBe(11_000);
        expect(usual(lines)).toBeUndefined();
        expect(usual(lines, APPLY, 'gh')).toBeUndefined();
    });

    test('a machine made again under the same name starts with no past', () => {
        // Given - three runs, and a machine of that name created before the last one
        const three = [ran(40_000), ran(50_000), ran(60_000)];
        const made = ran(55_000, { call: 'machines.create', part: '' });

        // Then - the runs of the machine that is gone are not its own
        expect(usual([...three, { ...made, target: 'tmp-bench9' }])).toBe(50_000);
        expect(usual([...three, made])).toBeUndefined();
    });

    test('a part of an act, or an act on several machines, has no usual time', () => {
        // Given - three runs of the whole act
        const three = [ran(40_000), ran(50_000), ran(60_000)];

        // Then - only the whole act on one machine is said
        expect(usual(three)).toBe(50_000);
        expect(
            usual(three, { ...APPLY, inputs: { ...APPLY.inputs, only: 'plugins' } }),
        ).toBeUndefined();
        expect(usual(three, { ...APPLY, inputs: { machines: ['m1', 'm2'] } })).toBeUndefined();
    });
});
