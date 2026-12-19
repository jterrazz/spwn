import { describe, expect, test } from 'vitest';

import { ago, asOf, NB, stamp, stampOf } from '../said.ts';
import { pinnedToUtc } from './zone.ts';

// value: the proof harness's clock, 2026-12-13 10:00 UTC; the hours are said in UTC, which the suite pins.
const NOW = Date.parse('2026-12-13T10:00:00Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('said', () => {
    pinnedToUtc();

    test('an age is said as the demo says it: now, seconds, minutes, hours, then the day it was', () => {
        // Given - ages around each threshold of the demo's `ago` (util.js)
        // Then - "now" under 5 s, rounded seconds, minutes and hours, and the day once a day has passed
        expect([
            ago(4999, NOW),
            ago(5000, NOW),
            ago(59_400, NOW),
            ago(6 * MINUTE, NOW),
            ago(HOUR - 1, NOW),
            ago(2 * HOUR, NOW),
            ago(DAY - 1, NOW),
            ago(DAY, NOW),
            ago(30 * HOUR, NOW),
        ]).toStrictEqual([
            'now',
            `5${NB}s ago`,
            `59${NB}s ago`,
            `6${NB}min ago`,
            `60${NB}min ago`,
            `2${NB}h ago`,
            `24${NB}h ago`,
            'Dec 12',
            'Dec 12',
        ]);
    });

    test('an instant is said by its hour, and by its day too once it is more than twenty hours old', () => {
        // Given - instants 6 min, exactly 20 h and a day old
        // Then - the hour alone up to 20 h, the day and the hour past it (the demo's `stamp`)
        expect([
            stamp(NOW - 6 * MINUTE, NOW),
            stamp(NOW - 20 * HOUR, NOW),
            stamp(NOW - DAY, NOW),
        ]).toStrictEqual(['09:54', '14:00', 'Dec 12, 10:00']);
    });

    test('a value kept says when it was read: seconds under a minute, the hour today, the day before', () => {
        // Given - the values this proof names
        // Then - the stamps of design-system section 4, the day alone at a device's scale (UI-SPEC section 2)
        expect(asOf(NOW - 12_000, NOW, 'block')).toBe(`12${NB}s ago`);
        expect(asOf(NOW - 78 * MINUTE, NOW, 'block')).toBe('as of 08:42');
        expect(asOf(Date.parse('2026-12-09T10:02:00Z'), NOW, 'block')).toBe('as of Dec 9, 10:02');
        expect(asOf(NOW - 3 * DAY, NOW, 'device')).toBe('as of Dec 10');
    });

    test('a live value carries no stamp; a kept one does; one never read carries none', () => {
        // Given - the values this proof names
        // Then - only the kept read is stamped
        expect(
            stampOf({ at: NOW - 5 * MINUTE, kept: false, kind: 'read', value: 1 }, NOW),
        ).toBeUndefined();
        expect(stampOf({ at: NOW - 5 * MINUTE, kept: true, kind: 'read', value: 1 }, NOW)).toBe(
            'as of 09:55',
        );
        expect(stampOf({ kind: 'unread', said: 'no engine answers' }, NOW)).toBeUndefined();
    });
});
