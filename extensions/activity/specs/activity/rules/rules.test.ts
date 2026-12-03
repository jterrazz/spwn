import { due, overloaded, rate, summary, within } from '../../../internal/domain/history.ts';

describe('rules', () => {
    test('testASampleIsDueOnceTheLastIsOldEnough: a sample is due from the sixtieth second after the last, and not before', () => {
        // Given - a last sample at the hundredth second, and the first
        const asked = [due(100, 159, 60), due(100, 160, 60), due(0, 1000, 60)];

        // Then - it is not due at 59 seconds, it is at 60, and the first is always due
        expect(asked).toStrictEqual([false, true, true]);
    });

    test('testASpanCountsBackFromTheNewestSample: six minutes back from the newest holds what is younger than six minutes, the newest included', () => {
        // Given - the newest at the thousandth second
        const asked = [within(1000, 1000, 360), within(641, 1000, 360), within(640, 1000, 360)];

        // Then - the newest is within, the younger is, and the one exactly six minutes old is not
        expect(asked).toStrictEqual([true, true, false]);
    });

    test('testTheSummaryIsThePeakAndTheMeanAndNothingWithoutASample: the peak and the mean, and neither with no sample', () => {
        // Given - three samples, and none
        const read = [summary([20, 90, 41]), summary([])];

        // Then - they are said for samples, and not for none
        expect(read).toStrictEqual([{ mean: 50, peak: 90 }, undefined]);
    });

    test('testOverloadedIsThreeSamplesReadInARowOverTheLimit: three samples in a row, each read, over the limit', () => {
        // Given - histories and what they say of the machine
        const cases: readonly {
            readonly busy: readonly (number | undefined)[];
            readonly overloaded: boolean;
        }[] = [
            { busy: [95, 96, 97], overloaded: true },
            { busy: [10, 95, 96, 97], overloaded: true },
            { busy: [95, 96, 90], overloaded: false },
            { busy: [95, 20, 97, 98], overloaded: false },
            { busy: [95, 96], overloaded: false },
            { busy: [95, undefined, 97, 98], overloaded: false },
            { busy: [95, 96, undefined], overloaded: false },
        ];

        // Then - each is judged over 90
        expect(cases.map((one) => overloaded(one.busy, 90))).toStrictEqual(
            cases.map((one) => one.overloaded),
        );
    });

    test('testARateIsTheMovePerSecondAndNoneWhenTheCountWentBack: a rate is the move per second in megabytes to a tenth, and none when the count went back, never a zero', () => {
        // Given - a move, no move, no time, and a count gone back
        const rates = [
            rate(0, 126_000_000, 60),
            rate(5, 5, 60),
            rate(0, 100, 0),
            rate(900, 100, 60),
        ];

        // Then - the move is the rate, no move is a zero rate, and no time or a count gone back gives none
        expect(rates).toStrictEqual([2.1, 0, undefined, undefined]);
    });
});
