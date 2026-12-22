import { background } from '../../../../../kernel/confirmation/context.ts';
import { Beats } from '../../../internal/application/beats.ts';

describe('idle', () => {
    test('one idle minute asks the hypervisor for names once', async () => {
        // Given - a stable fleet and the normal one-second tick
        let lists = 0;
        const beats = new Beats({
            jobs: [],
            lane: { busy: () => false },
            names: async () => {
                lists += 1;
                return await Promise.resolve(['dev']);
            },
            stopped: async () => await Promise.resolve(true),
        });
        for (let at = 0; at < 60_000; at += 1000) {
            await beats.tick(background(), at);
        }

        // Then - one child for discovery, with an early refresh for a new page
        expect(lists).toBe(1);
        beats.seen('machine/lab/activity', '');
        await beats.tick(background(), 59_999);
        expect(lists).toBe(2);
    });
});
