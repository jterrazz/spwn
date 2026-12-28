import { background } from '../../../../../kernel/confirmation/context.ts';
import { minute, timers } from '../../../__tests__/engine/life/beating.ts';
import { Beats } from '../../../internal/application/beats.ts';

describe('idle', () => {
    test('a beat asks the names of the machines once, and leaves no timer behind', async () => {
        // Given - a fleet whose one machine is stopped, its lists counted
        let lists = 0;
        const { after, waiting } = timers();
        const beats = new Beats({
            after,
            jobs: [],
            lane: { busy: () => false },
            names: async () => {
                lists += 1;
                return await Promise.resolve(['dev']);
            },
            stopped: async () => await Promise.resolve(true),
        });

        // When - ten beats pass
        for (let at = 1; at <= 10; at += 1) {
            await beats.tick(background(), at * minute);
        }

        // Then - one list a beat, and nothing left that would wake the engine between two
        expect([lists, waiting()]).toStrictEqual([10, 0]);
    });
});
