import { describe, expect, test } from 'vitest';

import { factOf, isHeld, isUnread, tells, told } from '../fact.ts';
import { crossed, late } from './crossing.ts';
import { ORDERS, outdone, played, resumed } from './pressing.ts';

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
        const older = { answer: 'older', kind: 'answer' } as const;
        const isLeft = tells(
            fact,
            { at: 10, key: '', rev: 1, stale: false, told: older },
            100,
            () => {},
        );

        // Then - the answer stays, and the fact says it is to be asked
        expect([isLeft, fact.held?.answer]).toStrictEqual([false, 'asked']);
    });

    test('a failure dropped for a read under way is not forgotten once that read is cut', () => {
        // Given - an answer held, and a call asked at 50 ms that has not ended
        const wanted = { call: 'ports.list', input: {}, what: 'ports' };
        const fact = { ...factOf(wanted, { answer: 'held', at: 10 }), asking: 50, rev: 1 };

        // When - the watch tells a failure read at 20 ms
        const failure = { code: 'ports.unread', when: 'the guest is asleep' };
        const one = { at: 20, key: '', rev: 2, stale: false };
        tells(fact, { ...one, told: { failure, kind: 'failure' } }, 100, () => {});

        // Then - the page waits on, and what it holds is not the last thing the engine said
        expect([isUnread(fact), isHeld(fact)]).toStrictEqual([false, false]);
    });

    test('a failure of the call stays over what the watch read before it', () => {
        // Given - a call asked at 50 ms that failed, over an answer held
        const wanted = { call: 'ports.list', input: {}, what: 'ports' };
        const fact = { ...factOf(wanted, { answer: 'held', at: 10 }), answered: 50, asking: 50 };
        const failure = { code: 'ports.unread', when: 'the guest is asleep' };
        const failed = { failure, kind: 'failure' } as const;
        told(fact, failed, 50, () => {});

        // When - the watch tells an answer no longer true, that failure, then an answer true when it was read
        const answer = { answer: 'older', kind: 'answer' } as const;
        const tellings = [
            { at: 20, key: '', rev: 1, stale: true, told: answer },
            { at: 30, key: '', rev: 2, stale: false, told: failed },
            { at: 40, key: '', rev: 3, stale: false, told: answer },
        ];
        const drawn = tellings.map((one) => [tells(fact, one, 100, () => {}), isUnread(fact)]);

        // Then - the failure stays drawn, and only a last word that is an answer has the fact asked
        expect(drawn).toStrictEqual([
            [true, true],
            [true, true],
            [false, true],
        ]);
    });

    test('answers crossed in any order never draw an older truth, and end on the last one', async () => {
        // Given - three hundred windows whose answers, acts, sleeps and engines cross as their seed says
        const seeds = Array.from({ length: 300 }, (_, at) => at + 1);

        // When - each is played
        const wrong = await Promise.all(seeds.map(async (seed) => await crossed(seed)));

        // Then - none drew an old answer as true, over a newer one, or stayed on it
        expect(wrong.flat()).toStrictEqual([]);
    });

    test.each(['page', 'banner'] as const)(
        'no order of presses, answers and restarts lets an old failure speak, by the button of the %s',
        async (button) => {
            // Given - a read cut at 30 s, then every order of two presses, the old failure, what is read since and a restart
            const orders = ORDERS.length;

            // When - each is played
            const wrong = await Promise.all(
                ORDERS.map(async (order) => await played(order, button)),
            );

            // Then - a press asks once and waits, its own end is drawn, and the old failure changes nothing after it
            expect([orders > 1000, wrong.flat()]).toStrictEqual([true, []]);
        },
    );

    test('an answer read before a failure the watch told since never speaks over it', async () => {
        // Given - a read pressed after the cut, a failure read since it was asked, then what the call read before
        const drawn = await outdone();

        // Then - the failure stays, for the watch to end
        expect(drawn).toStrictEqual({ isUnread: true, value: undefined });
    });

    test('a failure the watch tells leaves the next try of a read cut, whose answer is drawn', async () => {
        // Given - a read cut, its old failure told before its next try and again during it
        const [asked, end] = await resumed();

        // Then - it asked again alone, and its answer is drawn
        expect([asked, end]).toStrictEqual([1, { isUnread: false, value: 'end' }]);
    });
});
