import { describe, expect, test } from 'vitest';

import type { JournalEntry } from '../../../../../../application/fleet/model.ts';
import { NB } from '../../../../../../application/fleet/said.ts';
import { ago, historyOf, nightOf } from '../history.ts';

const NOW = Date.parse('2026-12-13T10:00:00Z');
const NIGHT = Date.parse('2026-12-13T03:00:00Z');

const entry = (at: number, what: string, night = false): JournalEntry => ({
    at,
    duration: 1000,
    night,
    what,
    where: 'development-linux',
    who: 'You',
});

describe('history', () => {
    test('keeps its three newest lines, grouped since last night, last night, then earlier', () => {
        // Given - four lines of the machine and one of another
        const journal = [
            entry(NIGHT - 5 * 3_600_000, 'Restarted'),
            entry(NOW - 6 * 60_000, 'Opened a terminal'),
            entry(NIGHT + 22 * 60_000, 'Backed up', true),
            entry(NIGHT - 3 * 3_600_000, 'Applied'),
            { ...entry(NOW, 'Elsewhere'), where: 'web-server' },
        ];

        // Then - the groups in order, the oldest line left out
        expect(
            historyOf(journal, 'development-linux', NOW).map((group) => [
                group.name,
                group.entries.map((one) => one.what),
            ]),
        ).toStrictEqual([
            ['Since last night', ['Opened a terminal']],
            ['Last night', ['Backed up']],
            ['Earlier', ['Applied']],
        ]);
    });

    test('says how long ago under a day, and takes the night before when 03:00 is under two hours ago', () => {
        // Given - an hour after 03:00
        const early = NIGHT + 3_600_000;

        // Then - the words and the night
        expect(ago(6 * 60_000, NOW)).toBe(`6${NB}min ago`);
        expect(nightOf(NOW)).toBe(NIGHT);
        expect(nightOf(early)).toBe(NIGHT - 86_400_000);
    });
});
