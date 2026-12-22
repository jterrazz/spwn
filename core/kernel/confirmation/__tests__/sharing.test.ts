import { background } from '../context.ts';
import { asOne, sharedOf } from '../sharing.ts';

describe('sharing', () => {
    test('the parts of one work share one thing, which ends with it even when it fails', async () => {
        // Given - a work of two parts that fails, and what is done as it ends
        const seen: unknown[] = [];
        let left = background();
        const work = asOne(background(), async (context) => {
            left = context;
            seen.push(sharedOf(context) === sharedOf(context), sharedOf(context) !== undefined);
            sharedOf(context)?.ending(async () => {
                seen.push('ended');
                await Promise.resolve();
            });
            return await Promise.reject(new Error('cut'));
        });

        // Then - its failure is its own, its end was done, and its context shares nothing after
        await expect(work).rejects.toThrow('cut');
        expect(seen).toStrictEqual([true, true, 'ended']);
        expect(sharedOf(left)).toBe(undefined);
        expect(sharedOf(background())).toBe(undefined);
    });
});
