import { background } from '../../../../../kernel/confirmation/context.ts';
import { withBegins } from '../../../../../kernel/confirmation/doing.ts';
import { Beats } from '../../../internal/application/beats.ts';
import { settling } from '../../../internal/application/settling.ts';

// value: a beat of no machine whose first work answers what it is handed, one answer at each asking.
function beating(...answers: readonly (() => Promise<boolean>)[]) {
    const asked: number[] = [];
    const told: string[] = [];
    let now = 0;
    const beats = new Beats({
        first: settling(async () => {
            asked.push(now);
            return await (answers[asked.length - 1]?.() ?? Promise.resolve(true));
        }),
        jobs: [],
        lane: { busy: () => false },
        names: async () => await Promise.resolve([]),
        stopped: async () => await Promise.resolve(false),
    });
    const tick = async (at: number): Promise<void> => {
        now = at;
        await beats.tick(background(), at, (said) => {
            told.push(said);
        });
    };
    return { asked, tick, told };
}

describe('settling', () => {
    test('looking for interrupted work alone leaves all facts fresh', async () => {
        // Given - an engine that has nothing to repair
        const seen: string[] = [];
        const context = withBegins(background(), (acts) => {
            seen.push(...acts);
            return () => {
                seen.push('end');
            };
        });
        const first = settling(async () => {
            seen.push('checked');
            return true;
        });

        // When - it looks once, then the next beat comes
        for (const at of [1000, 61_000]) {
            await first(context, at, (said) => {
                seen.push(said);
            });
        }

        // Then - it checked once and announced no changes
        expect(seen).toStrictEqual(['checked']);
    });

    test('what an earlier engine left is settled at the first tick, asked again while it is held, and never after', async () => {
        // Given - a settling the first tick finds held
        const { asked, tick, told } = beating(async () => await Promise.resolve(false));

        // When - the engine ticks
        for (const at of [1000, 61_000, 121_000, 181_000]) {
            await tick(at);
        }

        // Then - it was asked until it was done
        expect([asked, told]).toStrictEqual([[1000, 61_000], []]);
    });

    test('a settling that fails is told, and asked again at the next beat', async () => {
        // Given - a settling that fails once
        const { asked, tick, told } = beating(
            async () => await Promise.reject(new Error('no list')),
        );

        // When - the engine beats three times
        for (const at of [1000, 61_000, 121_000]) {
            await tick(at);
        }

        // Then - the second beat asked it, and the third did not
        expect([asked, told]).toStrictEqual([
            [1000, 61_000],
            ['what an earlier engine left could not be settled: no list'],
        ]);
    });

    test('a settling that lasts holds back no tick, and is not begun twice', async () => {
        // Given - a settling that has not ended
        const gate = Promise.withResolvers<boolean>();
        const { asked, tick } = beating(async () => await gate.promise);

        // When - the engine ticks twice, then it ends
        const first = tick(1000);
        await tick(2000);
        gate.resolve(true);
        await first;

        // Then - it was asked once
        expect(asked).toStrictEqual([1000]);
    });
});
