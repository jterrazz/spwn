import { clock } from '../clock.ts';

describe('clock', () => {
    test('a timer resolves once its time of the wall is reached', async () => {
        // Given - a timer twenty milliseconds ahead
        const asked = clock.now();
        await clock.timer(asked + 20);
        const waited = clock.now() - asked;

        // Then - it resolved no sooner
        expect(waited).toBeGreaterThanOrEqual(19);
    });

    test('a timer whose signal is aborted resolves at once, and one aborted before it is asked never waits', async () => {
        // Given - a timer an hour ahead, aborted while it waits, and another asked with a signal already aborted
        const asked = clock.monotonic();
        const told = new AbortController();
        const waiting = clock.timer(clock.now() + 3_600_000, told.signal);
        told.abort();
        await waiting;
        await clock.timer(clock.now() + 3_600_000, told.signal);
        const waited = clock.monotonic() - asked;

        // Then - both resolved long before their hour
        expect(waited).toBeLessThan(1000);
    });
});
