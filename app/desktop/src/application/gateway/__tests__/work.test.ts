import { describe, expect, test } from 'vitest';

import { working } from '../work.ts';

// value: a hook that keeps what it was told.
function failures(): { readonly failed: (error: unknown) => void; readonly told: unknown[] } {
    const told: unknown[] = [];
    return {
        failed: (error) => {
            told.push(error);
        },
        told,
    };
}

describe('work', () => {
    test('a work begins at once, and the desktop waits for its end', async () => {
        // Given - a work that ends when the proof says
        const { failed, told } = failures();
        const work = working(failed);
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

        // Then - it began before the press returned, ended before the wait did, and told no failure
        expect([said, told]).toStrictEqual([['begun', 'pressed', 'ended'], []]);
    });

    test('a work that fails is told to the composition, and nothing is left to wait for', async () => {
        // Given - a work that fails
        const { failed, told } = failures();
        const work = working(failed);
        const refused = new Error('refused');
        work.begin(async () => {
            await Promise.reject(refused);
        });

        // When - the desktop waits twice
        await work.settled();

        // Then - the failure was told once, and the second wait has nothing left
        await expect(work.settled()).resolves.toBeUndefined();
        expect(told).toStrictEqual([refused]);
    });
});
