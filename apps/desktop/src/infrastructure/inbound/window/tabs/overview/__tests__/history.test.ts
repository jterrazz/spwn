import { describe, expect, test } from 'vitest';

import type { JournalEntry } from '../../../../../../application/fleet/model.ts';
import { historyOf, nightOf } from '../history.ts';

// value: the journal groups entries around 03:00 on the machine's local clock.
const NOW = Date.parse('2026-12-13T10:00:00');
const NIGHT = Date.parse('2026-12-13T03:00:00');

const entry = (at: number, what: string, night = false): JournalEntry => ({
    at,
    duration: 1000,
    night,
    what,
    where: 'domekitchen-linux',
    who: 'You',
});

describe('history', () => {
    test('keeps its three newest lines, grouped since last night, last night, then earlier', () => {
        // Given - four lines of the machine and one of another
        const journal = [
            entry(NIGHT - 5 * 3_600_000, 'Restarted'),
            entry(NOW - 6 * 60_000, 'Opened a terminal'),
            entry(NIGHT + 22 * 60_000, 'Applied Machinefile', true),
            entry(NIGHT - 3 * 3_600_000, 'Applied'),
            { ...entry(NOW, 'Elsewhere'), where: 'web-server' },
        ];

        // Then - the groups in order, the oldest line left out
        expect(
            historyOf(journal, 'domekitchen-linux', NOW).map((group) => [
                group.name,
                group.entries.map((one) => one.what),
            ]),
        ).toStrictEqual([
            ['Since last night', ['Opened a terminal']],
            ['Last night', ['Applied Machinefile']],
            ['Earlier', ['Applied']],
        ]);
    });

    test('lines of machines take no room of the others, and what they were refused is not there', () => {
        // Given - three old acts of the owner, then four acts and three refusals of dev
        const asker = { creation: 'dev@20261130T000000Z', name: 'dev' };
        const own = ['Started', 'Stopped', 'Applied'].map((what, n) =>
            entry(NOW - (n + 10) * 60_000, what),
        );
        const acts = ['a', 'b', 'c', 'd'].map((what, n) => ({
            ...entry(NOW - (n + 4) * 60_000, what),
            asker,
            result: 'done' as const,
        }));
        const refusals = [1, 2, 3].map((n) => ({
            ...entry(NOW - n * 60_000, 'refused'),
            asker,
            result: 'refused' as const,
        }));

        // Then - the owner's three stay, under the three newest acts of dev
        expect(
            historyOf([...refusals, ...acts, ...own], 'domekitchen-linux', NOW).flatMap((group) =>
                group.entries.map((one) => one.what),
            ),
        ).toStrictEqual(['a', 'b', 'c', 'Started', 'Stopped', 'Applied']);
    });

    test('a Mac linked under the name of a machine leaves nothing in its history', () => {
        // Given - a restart of the machine, and another Mac of its name linked then forgotten
        const journal = ['machines.restart', 'devices.link', 'devices.forget'].map((who) => ({
            ...entry(NOW, who),
            who,
        }));

        // Then - the restart alone
        expect(
            historyOf(journal, 'domekitchen-linux', NOW).flatMap((group) =>
                group.entries.map((one) => one.what),
            ),
        ).toStrictEqual(['machines.restart']);
    });

    test('takes the night before when 03:00 is under two hours ago', () => {
        // Given - an hour after 03:00
        const early = NIGHT + 3_600_000;

        // Then - the night
        expect(nightOf(NOW)).toBe(NIGHT);
        expect(nightOf(early)).toBe(NIGHT - 86_400_000);
    });
});
