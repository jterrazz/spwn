import {
    closeTries,
    isDue,
    memoryOf,
    powerOf,
    seenDown,
    seenUp,
    spent,
    triedAt,
    untried,
    waitsFor,
} from '../upheld.ts';

const minute = 60_000;
const plugged = { battery: false, percent: 100 };

describe('upheld', () => {
    test('testATryIsMadeAtOnceThenLaterEachTime: the tries wait 1, 5, 15 and 30 minutes, then an hour each', () => {
        // Given - a machine never tried
        let tried = untried;
        const waits: number[] = [];

        // When - eight tries are made, each at the moment it is due
        for (let at = 0; waits.length < 8; at = tried.due) {
            tried = triedAt(tried, at, undefined);
            waits.push((tried.due - at) / minute);
        }

        // Then - the first is made at once, and each waits longer until every hour
        expect([isDue(untried, 0), waits]).toStrictEqual([true, [1, 5, 15, 30, 60, 60, 60, 60]]);
    });

    test('testTenMinutesUpForgetTheTries: a machine that dies again before ten minutes keeps its tries, one up for ten has none', () => {
        // Given - a machine tried five times
        let tried = untried;
        for (let count = 0; count < closeTries; count += 1) {
            tried = triedAt(tried, 0, 'why');
        }

        // When - it is seen up for nine minutes then down, or up for ten
        const nine = seenDown(seenUp(seenUp(tried, 0), 9 * minute));
        const ten = seenDown(seenUp(seenUp(tried, 0), 10 * minute));

        // Then - only ten minutes up forget what was tried
        expect([spent(nine), spent(ten), ten.tries]).toStrictEqual([true, false, 0]);
    });

    test('testAClockSetBackHoldsNoTry: a try due further away than the longest wait is due now', () => {
        // Given - a machine tried on a clock a day ahead
        const tried = triedAt(untried, 24 * 60 * minute, undefined);

        // Then - it is due once the clock is set back, and not a moment before its wait otherwise
        expect([isDue(tried, 0), isDue(tried, 24 * 60 * minute + 1)]).toStrictEqual([true, false]);
    });

    test.each([
        ['plugged in with room', { memory: 16_384, power: plugged }, [4096], 4096, undefined],
        ['the last megabyte', { memory: 12_288, power: plugged }, [4096], 4096, undefined],
        ['one megabyte short', { memory: 12_287, power: plugged }, [4096], 4096, 'too little memory'],
        [
            'on battery at 21%',
            { memory: 16_384, power: { battery: true, percent: 21 } },
            [],
            4096,
            undefined,
        ],
        [
            'on battery at 20%',
            { memory: 16_384, power: { battery: true, percent: 20 } },
            [],
            4096,
            'this Mac is on its battery, at 20% or less',
        ],
        ['power unread', { memory: 16_384 }, [], 4096, 'whether this Mac is plugged in'],
        ['memory unread', { power: plugged }, [], 4096, 'the memory of this Mac'],
        [
            'a running machine unread',
            { memory: 16_384, power: plugged },
            [undefined],
            4096,
            'the memory of this Mac',
        ],
    ])('testWhatAStartWaitsFor: %s', (_, ground, running, wanted, said) => {
        // When - a start nobody watches is judged
        const waits = waitsFor(ground, { running, wanted });

        // Then - it waits for the one reason, or for none
        expect(waits?.startsWith(said ?? '-')).toBe(said === undefined ? undefined : true);
    });

    test('testWhatTheMacSaysIsReadOrNotRead: the source, the charge and the memory, and nothing guessed', () => {
        // Given - what the two programs print, whole, cut and wrong
        const battery =
            "Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t19%; discharging; (no estimate) present: true\n";
        const powers = [
            battery,
            "Now drawing from 'AC Power'\n",
            "Now drawing from 'Battery Power'\n",
            '',
        ].map((one) => powerOf(one));

        // Then - each is read as it says, and what it does not say is not read
        expect([powers, memoryOf('17179869184\n'), memoryOf(''), memoryOf('0\n')]).toStrictEqual([
            [{ battery: true, percent: 19 }, plugged, undefined, undefined],
            16_384,
            undefined,
            undefined,
        ]);
    });
});
