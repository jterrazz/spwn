import { describe, expect, test } from 'vitest';

import { servedOf } from '../../../../../application/fleet/read.ts';
import { fleetOf, once } from '../../pages/machine/__tests__/fixture.tsx';
import { identified } from '../readings.ts';

const NOW = Date.parse('2026-12-13T10:00:00Z');

describe('readings', () => {
    test.each([
        [2700, '45 min'],
        [9000, '2 h'],
        [86_399, '23 h'],
        [86_400, '1 d'],
        [288 * 3600, '12 d'],
    ])('a Mac up for %i seconds says %s', (uptimeSeconds, said) => {
        // Given - this Mac, and how long it has been up
        const [mac] = once(fleetOf().devices);
        if (mac === undefined) {
            throw new Error('the fixture holds a Mac');
        }
        const value = { channels: [], fingerprint: '', uptimeSeconds };
        const read = { at: NOW, kept: false, kind: 'read', value } as const;

        // Then - days once there is one
        expect(servedOf(identified(mac, read, NOW).up)).toBe(said);
    });
});
