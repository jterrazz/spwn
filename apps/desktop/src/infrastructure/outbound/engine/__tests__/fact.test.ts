import { describe, expect, test } from 'vitest';

import { factOf, tells } from '../fact.ts';
import { crossed, late } from './crossing.ts';

describe('fact', () => {
    test('an answer asked before the watch read the fact never replaces what it told', async () => {
        // Given - a call asked at 10 ms and answered last, and a telling read at 50 ms, or at 5 ms
        const [older, newer] = [await late(10, 50), await late(10, 5)];

        // Then - of the two, the one read later is drawn, as true
        expect(older).toMatchObject({ kept: false, value: 'told' });
        expect(newer).toMatchObject({ kept: false, value: 'asked' });
    });

    test('a telling dropped for a newer answer that is no longer true has the fact asked', () => {
        // Given - an answer of 50 ms an act made old since, with no call asked after it
        const wanted = { call: 'machines.list', input: {}, what: 'machines' };
        const fact = { ...factOf(wanted, { answer: 'asked', at: 50 }), answered: 50, asking: 50 };

        // When - the watch tells what it read at 10 ms
        const told = { answer: 'older', kind: 'answer' } as const;
        const isLeft = tells(fact, { at: 10, key: '', rev: 1, stale: false, told }, 100, () => {});

        // Then - the answer stays, and the fact says it is to be asked
        expect([isLeft, fact.held?.answer]).toStrictEqual([false, 'asked']);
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
