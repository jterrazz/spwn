import { Pace } from '../pace.ts';

describe('pace', () => {
    test('what was spent is owed back at its share, past a burst, and no wait is longer than a second', () => {
        // Given - a tenth of the time, fifty milliseconds of it at once
        const pace = new Pace(1 / 10, 50);

        // When - reading takes 50 ms, then 10 more at once, then 1 ms after a second, then a whole minute
        const waits = [
            pace.spent(1000, 50),
            pace.spent(1000, 10),
            pace.spent(2000, 1),
            pace.spent(2000, 60_000),
        ];

        // Then - the burst is free, what is past it costs ten times itself, and time pays it back
        expect(waits).toStrictEqual([0, 100, 0, 1000]);
    });
});
