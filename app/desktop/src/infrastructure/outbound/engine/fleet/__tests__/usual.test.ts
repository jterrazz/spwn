import { describe, expect, test } from 'vitest';

import type { Call } from '../../../../../application/fleet/model.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import { heard, line } from './bench.ts';
import { told } from './told.ts';

type Ran = { readonly call?: string; readonly outcome?: string; readonly target?: string };

const DEV = 'development-linux';
const APPLY: Call = { inputs: { machines: ['m1'] }, name: 'machinefile.apply' };

const ran = (took: number, { call, outcome, target }: Ran = {}) => ({
    actor: 'you',
    at: new Date(took).toISOString(),
    call: call ?? 'machinefile.apply',
    outcome: outcome ?? 'done',
    target: target ?? DEV,
    took,
});

function usual(lines: readonly object[], call = APPLY) {
    const { engine, fleet } = told();
    heard(fleet.journal);
    engine.of('journal.show')[0]?.tell(line({ answer: { lines } }));
    const time = fleet.usual(call);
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
        expect(usual([...two, ran(60_000, { target: 'tmp-bench4' })])).toBeUndefined();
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
