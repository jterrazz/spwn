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

    test('testWhatAStartWaitsFor: too little memory left, a low battery with no plug, or either unread', () => {
        // Given - grounds of a Mac, each with the memory its running machines have, for a machine of 4 GB
        const low = { battery: true, percent: 20 };
        const grounds = [
            [{ memory: 16_384, power: plugged }, [4096]],
            [{ memory: 12_288, power: plugged }, [4096]],
            [{ memory: 12_287, power: plugged }, [4096]],
            [{ memory: 16_384, power: { ...low, percent: 21 } }, []],
            [{ memory: 16_384, power: low }, []],
            [{ memory: 16_384 }, []],
            [{ power: plugged }, [4096]],
            [{ memory: 16_384, power: plugged }, [undefined]],
        ] as const;

        // When - a start nobody watches is judged on each
        const waits = grounds.map(([ground, running]) =>
            waitsFor(ground, {
                running: running.map((size) => ({ id: 'dev', name: 'dev', size })),
                wanted: 4096,
            }),
        );

        // Then - the last megabyte and 21% are enough, and each other ground says its own reason
        const [room, exact, short, enough, battery, power, memory, machine] = waits;
        expect([room, exact, enough]).toStrictEqual([undefined, undefined, undefined]);
        expect(short).toMatch(/^too little memory.*; dev holds 4 GB$/u);
        expect(battery).toStartWith('this Mac is on its battery, at 20% or less');
        expect(power).toStartWith('whether this Mac is plugged in');
        expect([memory, machine]).toStrictEqual([
            'the memory of this Mac or of its machines could not be read',
            'the memory of this Mac or of its machines could not be read',
        ]);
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
