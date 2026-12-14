import { describe, expect, test } from 'vitest';

import type { JournalEntry } from '../../../../../../application/fleet/model.ts';
import { NB } from '../../../../../../application/fleet/said.ts';
import { agoOf, grouped, matching, nightOf, stamped } from '../lines.ts';

const NOW = Date.parse('2026-12-13T10:00:00Z');
const NIGHT = Date.parse('2026-12-13T03:00:00Z');

const plain = (said: string): string => said.replaceAll(NB, ' ');

const entry = (at: number, more: Partial<JournalEntry> = {}): JournalEntry => ({
    at,
    duration: 1000,
    night: false,
    what: 'Did it',
    where: 'tmp-bench4',
    who: 'You',
    ...more,
});

describe('lines', () => {
    test('last night is the 03:00 before now, or the one before that when it was under two hours ago', () => {
        // Given - ten o'clock, and half past three
        // Then - the first reads today's 03:00, the second yesterday's
        expect(nightOf(NOW)).toBe(NIGHT);
        expect(nightOf(Date.parse('2026-12-13T03:30:00Z'))).toBe(NIGHT - 86_400_000);
    });

    test('a time is said relative under a day, and by its date beyond it', () => {
        // Given - ages of 3 s, 30 s, 6 min, 2 h and 30 h
        // Then - now, seconds, minutes, hours, then the day
        expect(agoOf(3000, NOW)).toBe('now');
        expect(plain(agoOf(30_000, NOW))).toBe('30 s ago');
        expect(plain(agoOf(360_000, NOW))).toBe('6 min ago');
        expect(plain(agoOf(2 * 3_600_000, NOW))).toBe('2 h ago');
        expect(agoOf(30 * 3_600_000, NOW)).toBe('Dec 12');
    });

    test('a tooltip says the hour, and the day too once the line is older than twenty hours', () => {
        // Given - a line 6 min old and one a day old
        // Then - the first says its hour, the second its day and hour
        expect(stamped(NOW - 360_000, NOW)).toBe('09:54');
        expect(stamped(NOW - 86_400_000, NOW)).toBe('Dec 12, 10:00');
    });

    test('lines group as since last night, last night and earlier, newest first inside each', () => {
        // Given - one line of the day, two of the night, one before
        const lines = [
            entry(NIGHT - 5 * 3_600_000, { what: 'before' }),
            entry(NIGHT + 12 * 60_000, { night: true, what: 'night-a' }),
            entry(NOW - 360_000, { what: 'today' }),
            entry(NIGHT + 40 * 60_000, { night: true, what: 'night-b' }),
            entry(NIGHT + 2 * 3_600_000, { night: true, what: 'night-c' }),
        ];

        // Then - three groups, in that order, each newest first
        expect(
            grouped(lines, NOW).map((group) => [group.title, group.lines.map((one) => one.what)]),
        ).toStrictEqual([
            ['Since last night', ['today']],
            ['Last night', ['night-c', 'night-b', 'night-a']],
            ['Earlier', ['before']],
        ]);
    });

    test('a filter keeps the lines of one machine, one rule, one result and the night', () => {
        // Given - four lines
        const lines = [
            entry(1, { what: 'a' }),
            entry(2, { rule: 2, what: 'b', where: 'web-server' }),
            entry(3, { night: true, result: 'retried', rule: 1, what: 'c' }),
            entry(4, { rule: 0, what: 'd' }),
        ];
        const kept = (query: Readonly<Record<string, string>>): string[] =>
            lines.filter(matching(query)).map((one) => one.what);

        // Then - each filter narrows, and an empty rule is none
        expect(kept({})).toStrictEqual(['a', 'b', 'c', 'd']);
        expect(kept({ machine: 'web-server' })).toStrictEqual(['b']);
        expect(kept({ rule: '0' })).toStrictEqual(['d']);
        expect(kept({ night: '1', result: 'retried' })).toStrictEqual(['c']);
        expect(kept({ result: 'done' })).toStrictEqual(['a', 'b', 'd']);
    });
});
