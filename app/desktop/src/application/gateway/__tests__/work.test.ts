import { describe, expect, test } from 'vitest';

import { working } from '../work.ts';

describe('work', () => {
    test('a work begins at once, and the desktop waits for its end', async () => {
        // Given - a work that ends when the proof says
        const work = working();
        const said: string[] = [];
        const gate = Promise.withResolvers<undefined>();
        work.begin(async () => {
            said.push('begun');
            await gate.promise;
            said.push('ended');
        });

        // When - it is let end, and the desktop waits for what it began
        said.push('pressed');
        gate.resolve(undefined);
        await work.settled();

        // Then - it began before the press returned, and ended before the wait did
        expect(said).toStrictEqual(['begun', 'pressed', 'ended']);
    });

    test('a work that fails ends like any other, and nothing is left to wait for', async () => {
        // Given - a work that fails
        const work = working();
        work.begin(async () => {
            await Promise.reject(new Error('refused'));
        });

        // When - the desktop waits twice
        await work.settled();

        // Then - the second wait has nothing left
        await expect(work.settled()).resolves.toBeUndefined();
    });
});
