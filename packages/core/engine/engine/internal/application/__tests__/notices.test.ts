import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Need } from '../../../../findings/contract/findings.ts';
import type { Notice } from '../../../contract/notices.ts';
import { Notices } from '../notices.ts';

// value: a wait of two seconds, far past what a watch takes to end.
async function waited(): Promise<string> {
    await Bun.sleep(2000);
    return 'still waiting on the reading';
}

// value: what ends first: the work, or a wait of two seconds.
async function firstOf(work: Promise<void>): Promise<string> {
    const ended = async (): Promise<string> => {
        await work;
        return 'ended';
    };
    return await Promise.race([ended(), waited()]);
}

// value: a watch of the notices, opened on a context of its own, and what ends it and waits for its end.
function opened(notices: Notices): () => Promise<void> {
    const [context, stop] = withCancel(background());
    const watching = notices.watch(context, () => undefined);
    return async () => {
        stop();
        await watching;
    };
}

async function settled(): Promise<void> {
    await new Promise<void>((resolve) => {
        setImmediate(resolve);
    });
}

describe('notices', () => {
    test('an act that ended says how long it ran in its two largest units', async () => {
        // Given - a watch of the notices
        const got: Notice[] = [];
        const notices = new Notices({});
        const [context, stop] = withCancel(background());
        const watching = notices.watch(context, (notice) => {
            got.push(notice);
        });
        await settled();

        // When - acts of 45 s, 114 s, 2 min and 1 h 5 min end
        for (const took of [45_000, 114_000, 120_000, 3_900_000]) {
            notices.ended('machines.create', took, undefined);
        }
        await settled();
        stop();
        await watching;

        // Then - each says its time whole
        expect(got.map(({ body }) => body.split('after ')[1])).toStrictEqual([
            '45 s',
            '1 min 54 s',
            '2 min',
            '1 h 5 min',
        ]);
    });

    test('a watched reader catches up once per five quiet minutes and stops on close', async () => {
        // Given - the production reader with its default delay
        let now = 0;
        let due = Infinity;
        let wake: (() => void) | undefined;
        const reads: number[] = [];
        const notices = new Notices({
            after: (ms, done) => {
                due = now + ms;
                wake = done;
                return () => {
                    due = Infinity;
                };
            },
            needs: async () => {
                reads.push(now);
                return await Promise.resolve([]);
            },
        });
        const advance = async (ms: number): Promise<void> => {
            now += ms;
            if (now >= due) {
                due = Infinity;
                wake?.();
            }
            await settled();
        };
        const close = opened(notices);
        await settled();
        await advance(299_999);
        await advance(1);
        await advance(300_000);
        await close();
        const cancelled = due;
        await advance(300_000);

        // Then - never before the deadline, once on each interval, and no further timer after close
        expect(reads).toStrictEqual([0, 300_000, 600_000]);
        expect(cancelled).toBe(Infinity);
    });

    test('once every watch is closed, no reader reads the needs again, however many watches opened', async () => {
        // Given - notices that read the needs every 5 ms, counting each reading
        let reads = 0;
        const notices = new Notices({
            every: 5,
            needs: async () => {
                reads += 1;
                return await Promise.resolve([]);
            },
        });

        // When - two watches open and read a while, then both close, and many ticks pass
        const first = opened(notices);
        const second = opened(notices);
        await Bun.sleep(30);
        await first();
        await second();
        const closed = reads;
        await Bun.sleep(100);

        // Then - the needs were read while watched, and never after
        expect([closed > 0, reads]).toStrictEqual([true, closed]);
    });

    test('the last watch closed while a reading of the needs never answers ends at once', async () => {
        // Given - notices whose reading of the needs never answers, and one watch, its first reading begun
        const begun = Promise.withResolvers<true>();
        const never: ((needs: readonly Need[]) => void)[] = [];
        const notices = new Notices({
            every: 60_000,
            needs: async () => {
                begun.resolve(true);
                return await new Promise<readonly Need[]>((resolve) => {
                    never.push(resolve);
                });
            },
        });
        const [context, stop] = withCancel(background());
        const watching = notices.watch(context, () => undefined);
        await begun.promise;

        // When - the watch is ended
        stop();
        const ended = await firstOf(watching);

        // Then - it ends without the reading, which is never answered
        expect([ended, never.length]).toStrictEqual(['ended', 1]);
    });
});
