import { background } from '../../../../../kernel/confirmation/context.ts';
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
});
