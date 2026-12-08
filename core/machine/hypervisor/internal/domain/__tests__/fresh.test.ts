import { fresh } from '../fresh.ts';

describe('fresh', () => {
    test.each([
        ['read a second apart', 300, 300, 0.7, ''],
        ['read within the same printed second', 300, 300, 0.3, ''],
        ['answered again since', 300, 1200, 0.7, '10.0.0.5'],
    ])(
        'an entry that stood alive at the boot and whose printed time left did not fall, %s, is newer only once it grew past the slack',
        (_, stood, now, since, want) => {
            // Given - 10.0.0.5 alive at the boot, read again after `since` seconds

            // When - the address newer than the boot is asked
            const located = fresh(
                [{ address: '10.0.0.5', expires: stood }],
                [{ address: '10.0.0.5', expires: now }],
                since,
            );

            // Then - none while only the rounding of the printed seconds holds it, the address once it answered
            expect(located).toBe(want);
        },
    );
});
