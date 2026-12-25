import { describe, expect, test } from 'vitest';

import { crossed, late } from './crossing.ts';

describe('fact', () => {
    test('an answer asked before the watch read the fact never replaces what it told', async () => {
        // Given - a call asked at 10 ms and answered last, and a telling read at 50 ms, or at 5 ms
        const [older, newer] = [await late(10, 50), await late(10, 5)];

        // Then - of the two, the one read later is drawn, as true
        expect(older).toMatchObject({ kept: false, value: 'told' });
        expect(newer).toMatchObject({ kept: false, value: 'asked' });
    });

    test('answers crossed in any order never draw an older truth, and end on the last one', async () => {
        // Given - three hundred windows whose answers, acts, sleeps and engines cross as their seed says
        const seeds = Array.from({ length: 300 }, (_, at) => at + 1);

        // When - each is played
        const wrong = await Promise.all(seeds.map(async (seed) => await crossed(seed)));

        // Then - none drew an old answer as true, over a newer one, or stayed on it
        expect(wrong.flat()).toStrictEqual([]);
    });
});
