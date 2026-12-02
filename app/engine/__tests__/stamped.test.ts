import { stamped } from '../stamped.ts';

describe('stamped', () => {
    test('a time of the wall is written to the second in UTC, as the runtime writes it', () => {
        // Given - times across leap days, the ends of years and centuries, and the epoch
        const times = [
            0, 951_782_400_000, 951_868_799_999, 1_709_164_800_123, 1_767_225_599_999,
            1_798_761_600_000, 4_107_542_400_000, 253_402_300_799_000,
        ];

        // Then - each is the runtime's own writing of it, its milliseconds left out
        expect(times.map(stamped)).toStrictEqual(
            times.map((at) => new Date(at).toISOString().replace(/\.\d{3}Z$/u, 'Z')),
        );
    });
});
