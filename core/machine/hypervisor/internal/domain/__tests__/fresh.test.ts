import { fresh } from '../fresh.ts';

describe('fresh', () => {
    test.each([
        ['read a second apart', { now: 300, since: 0.7, want: '' }],
        ['read within the same printed second', { now: 300, since: 0.3, want: '' }],
        ['answered again since', { now: 1200, since: 0.7, want: '10.0.0.5' }],
    ])(
        'an entry that stood alive at the boot and whose printed time left did not fall, %s, is newer only once it grew past the slack',
        (_, { now, since, want }) => {
            // Given - 10.0.0.5 alive at the boot with 300 s left, read again after `since` seconds

            // When - the address newer than the boot is asked
            const located = fresh(
                [{ address: '10.0.0.5', expires: 300 }],
                [{ address: '10.0.0.5', expires: now }],
                since,
            );

            // Then - none while only the rounding of the printed seconds holds it, the address once it answered
            expect(located).toBe(want);
        },
    );
});
