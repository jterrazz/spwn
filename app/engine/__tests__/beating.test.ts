import { background, withCancel } from '@spwn/core/kernel/confirmation/context';

import { beating, tickEvery } from '../beating.ts';

// value: a clock held by the proof: a wait moves it by what it was asked, at once, and ends the run once it reached
// `until`; each tick is written down at the moment it was given, and one handed `slow` ends only once let go.
function clocked(until: number): {
    readonly clock: Parameters<typeof beating>[2];
    readonly context: ReturnType<typeof background>;
} {
    const [context, end] = withCancel(background());
    let now = 0;
    return {
        clock: {
            now: () => now,
            wait: async (ms) => {
                now += ms;
                if (now >= until) {
                    end();
                }
                await Promise.resolve();
            },
        },
        context,
    };
}

describe('beating', () => {
    test('the engine ticks its beats every second while it runs, each told the moment of its clock', async () => {
        // Given - a clock that ends the run once it reached 5 s
        const { clock, context } = clocked(5000);
        const ticks: number[] = [];

        // When - the engine beats until it ends
        const beats = {
            tick: async (_context: unknown, at: number) => {
                ticks.push(at);
                await Promise.resolve();
            },
        };
        await beating(context, beats, clock);

        // Then - one tick each second, the one at the end not given
        expect([tickEvery, ticks]).toStrictEqual([1000, [1000, 2000, 3000, 4000]]);
    });

    test('a tick that does not end holds no other back, and the end waits for it', async () => {
        // Given - a first tick that ends only once let go, then quick ones, until 4 s
        const { clock, context } = clocked(4000);
        const ticks: number[] = [];
        let release: () => void = () => undefined;
        const slow = new Promise<void>((resolve) => {
            release = resolve;
        });

        // When - the engine beats, the slow tick let go once the run ended
        let ended = false;
        const running = beating(
            context,
            {
                tick: async (_context, at) => {
                    ticks.push(at);
                    if (at === 1000) {
                        await slow;
                    }
                },
            },
            clock,
        ).then(() => {
            ended = true;
        });
        for (let turn = 0; turn < 100; turn += 1) {
            await Promise.resolve();
        }
        const before = [ended, [...ticks]];
        release();
        await running;

        // Then - every tick was given while the first hung, and the run ended only after it
        expect([before, ended]).toStrictEqual([[false, [1000, 2000, 3000]], true]);
    });
});
