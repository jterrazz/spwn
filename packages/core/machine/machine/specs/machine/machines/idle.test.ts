import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { watched } from '../../../internal/infrastructure/own/said.ts';

describe('idle', () => {
    test('at most five Tart children after the initial fleet list in a quiet minute', async () => {
        // Given - a fleet that stays unchanged until the first minute passes
        let elapsed = 0;
        const polls: number[] = [];
        await watched(
            background(),
            async () => {
                polls.push(elapsed);
                return await Promise.resolve(elapsed === 61_000);
            },
            async (_, ms) => {
                elapsed += ms;
                if (elapsed > 62_000) {
                    throw new Error('the watch kept polling');
                }
                return await Promise.resolve(elapsed < 62_000);
            },
        );

        // Then - bounded backoff, reset as soon as the fleet changes
        expect(polls).toStrictEqual([1000, 3000, 7000, 15_000, 31_000, 61_000]);
        expect(elapsed).toBe(62_000);
    });

    test('a quiet fleet whose files tell a change is listed whole twice a minute at most', async () => {
        // Given - files that tell a change, and none that comes
        const context = background();
        let elapsed = 0;
        const polls: number[] = [];
        await watched(
            context,
            async () => {
                polls.push(elapsed);
                return await Promise.resolve(false);
            },
            async (_, ms) => {
                elapsed += ms;
                return await Promise.resolve(elapsed <= 61_000);
            },
            {
                changes: () => context.signal,
                since: context.signal,
                tells: () => true,
            },
        );

        // Then - one early check and a full list every thirty seconds
        expect(polls).toStrictEqual([1000, 31_000, 61_000]);
    });

    test('a change during a list and a later store change both interrupt full backoff', async () => {
        // Given - a mutation one millisecond into full backoff and another during the refresh
        const [context, cancel] = withCancel(background());
        let next = new AbortController();
        let elapsed = 0;
        const lists: number[] = [];
        const wake = (): void => {
            const previous = next;
            next = new AbortController();
            previous.abort();
        };
        await watched(
            context,
            async () => {
                lists.push(elapsed);
                if (lists.length === 3) {
                    wake();
                }
                if (lists.length === 5) {
                    cancel();
                }
                return await Promise.resolve(false);
            },
            async (sleeping, ms) => {
                if (elapsed === 31_000 && lists.length === 2) {
                    elapsed += 1;
                    wake();
                }
                if (elapsed === 31_001 && lists.length === 4) {
                    elapsed += 2000;
                    wake();
                }
                if (!sleeping.signal.aborted) {
                    elapsed += ms;
                }
                return await Promise.resolve(!sleeping.signal.aborted);
            },
            {
                changes: () => next.signal,
                since: next.signal,
                tells: () => true,
            },
        );

        // Then - one list per wake, no concurrent reads, and none waits for the thirty seconds
        expect(lists).toStrictEqual([1000, 31_000, 31_001, 31_001, 33_001]);
    });
});
