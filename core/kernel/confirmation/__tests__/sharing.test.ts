import { background } from '../context.ts';
import { asOne, sharedOf } from '../sharing.ts';

describe('sharing', () => {
    test('the parts of one work share one thing, which ends with it even when it fails', async () => {
        // Given - a work that fails, and what its part shares
        const seen: string[] = [];
        let left = background();
        const work = asOne(background(), async (context) => {
            left = context;
            seen.push(sharedOf(context)?.over === false ? 'shared' : 'alone');
            return await Promise.reject(new Error('cut'));
        });

        // Then - its failure is its own, and its context shares nothing after
        const failed: unknown = await work.catch((error: unknown) => error);
        expect(String(failed)).toContain('cut');
        expect(seen).toStrictEqual(['shared']);
        expect(sharedOf(left)).toBeUndefined();
        expect(sharedOf(background())).toBeUndefined();
    });
});
