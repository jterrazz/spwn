import { afterAll, beforeAll } from 'vitest';

// value: the suite that calls it speaks hours in UTC, whatever zone the runner is in; the zone is put back after it.
export function pinnedToUtc(): void {
    const zone = process.env.TZ;
    beforeAll(() => {
        process.env.TZ = 'UTC';
    });

    afterAll(() => {
        if (zone === undefined) {
            delete process.env.TZ;
        } else {
            process.env.TZ = zone;
        }
    });
}
