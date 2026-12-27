import { background } from '../context.ts';
import { doing, withBegins } from '../doing.ts';

describe('doing', () => {
    test('a work of the engine says the acts it does as it begins and as it ends, though it fails', async () => {
        // Given - who is told of the acts
        const told: string[] = [];
        const context = withBegins(background(), (acts) => {
            told.push(`begins ${acts.join(' ')}`);
            return () => {
                told.push('ended');
            };
        });

        // When - one work fails, and one is told to nobody
        const failed: unknown = await doing(context, ['cups.wash', 'cups.dry'], async () => {
            told.push('washes');
            return await Promise.reject(new Error('broken'));
        }).catch((error: unknown) => error);
        const alone = await doing(
            background(),
            ['cups.wash'],
            async () => await Promise.resolve(1),
        );

        // Then - its end was said, and its failure is its own
        expect(told).toStrictEqual(['begins cups.wash cups.dry', 'washes', 'ended']);
        expect(String(failed)).toContain('broken');
        expect(alone).toBe(1);
    });
});
