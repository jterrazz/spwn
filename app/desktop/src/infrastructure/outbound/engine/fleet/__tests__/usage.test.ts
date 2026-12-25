import { describe, expect, test } from 'vitest';

import { isUnserved, UNSERVED } from '../../../../../application/fleet/read.ts';
import { changed, FLEET, heard, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

const ACTIVITY = line({ answer: { rates: [], samples: [], span: '1h' } });

// value: the list with the machine `m2`, stopped in `FLEET`, as `state` says.
const listed = (state: string) => ({
    answer: {
        machines: FLEET.machines.map((one) => (one.id === 'm2' ? { ...one, state } : one)),
    },
});

describe('usage', () => {
    test('a stopped machine is unmeasured and asks nothing', () => {
        // Given - the charts of a stopped machine, on a page left open for ten minutes
        const { engine, fleet, timer } = told();
        const [cpu, memory] = [
            heard(fleet.usage('m2', 'cpu', '1h')),
            heard(fleet.usage('m2', 'memory', '1h')),
        ];
        timer.pass(600_000);

        // Then - no call, and no figure
        expect(engine.of('activity.show')).toHaveLength(0);
        expect([last(cpu), last(memory)]).toMatchObject([{ value: UNSERVED }, { value: UNSERVED }]);
    });

    test('its activity is asked from the moment it runs, and no more once it stopped', async () => {
        // Given - the chart of a stopped machine
        const { engine, fleet, timer } = told();
        const cpu = heard(fleet.usage('m2', 'cpu', '1h'));

        // When - it starts, runs for a minute, then stops
        await changed(engine, 'machines.list', listed('running'));
        engine.of('activity.show')[0]?.tell(ACTIVITY);
        const read = valueOf(last(cpu));
        timer.pass(60_000);
        const polls = engine.of('activity.show').length;
        await changed(engine, 'machines.list', listed('stopped'));
        timer.pass(600_000);

        // Then - asked once a minute while it ran, and the call under way hung up
        expect([isUnserved(read), polls]).toStrictEqual([false, 2]);
        expect(engine.of('activity.show').map((one) => one.hung())).toStrictEqual([true, true]);
        expect(last(cpu)).toMatchObject({ kept: false, value: UNSERVED });
    });
});
