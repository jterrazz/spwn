import { describe, expect, test } from 'vitest';

import type { JournalEntry } from '../../../../../../application/fleet/model.ts';
import { grouped, lastNight, matching, nightOf, pagedOf, targetsOf } from '../lines.ts';

const NOW = Date.parse('2026-12-13T10:00:00Z');
const NIGHT = Date.parse('2026-12-13T03:00:00Z');

const entry = (at: number, more: Partial<JournalEntry> = {}): JournalEntry => ({
    at,
    duration: 1000,
    night: false,
    what: 'Did it',
    where: 'tmp-bench9',
    who: 'You',
    ...more,
});

// value: a start asked by a machine named dev, as it was made.
const by = (creation: string) => ({
    asker: { creation, name: 'dev' },
    call: 'machines.start',
    who: 'machines.start',
});

function interval() {
    // Given - the completed eight-hour UTC interval and a row from an arbitrary actor
    const within = lastNight(NOW);
    const end = NIGHT + 2 * 3_600_000;
    const start = end - 8 * 3_600_000;

    // Then - the first millisecond belongs to last night and the upper bound belongs to today
    expect(
        [start - 1, start, end - 1, end].map((at) =>
            within({ at, who: 'anyone', what: 'done', duration: 0, where: '' }),
        ),
    ).toStrictEqual([false, true, true, false]);
}

describe('lines', () => {
    test('uses the completed UTC night independently of the actor', interval);

    test('last night is the 03:00 before now, or the one before that when it was under two hours ago', () => {
        // Given - ten o'clock, and half past three
        // Then - the first reads today's 03:00, the second yesterday's
        expect(nightOf(NOW)).toBe(NIGHT);
        expect(nightOf(Date.parse('2026-12-13T03:30:00Z'))).toBe(NIGHT - 86_400_000);
    });

    test('lines group by calendar day, newest first inside each', () => {
        // Given - one line of the day, two of the night, one before
        const lines = [
            entry(NIGHT - 5 * 3_600_000, { what: 'before' }),
            entry(NIGHT + 12 * 60_000, { night: true, what: 'night-a' }),
            entry(NOW - 360_000, { what: 'today' }),
            entry(NIGHT + 40 * 60_000, { night: true, what: 'night-b' }),
            entry(NIGHT + 2 * 3_600_000, { night: true, what: 'night-c' }),
        ];

        // Then - two groups, in that order, each newest first
        expect(
            grouped(lines, NOW).map((group) => [group.title, group.lines.map((one) => one.what)]),
        ).toStrictEqual([
            ['Today', ['today', 'night-c', 'night-b', 'night-a']],
            ['Yesterday', ['before']],
        ]);
    });

    test('the same act asked by two machines of one name is two rows', () => {
        // Given - a start by dev, then by another machine made as dev
        const lines = [entry(NOW - 2000, by('dev@1')), entry(NOW - 1000, by('dev@2'))];

        // Then - neither is folded into the other
        expect(pagedOf(lines, NOW, 9).days[0]?.rows).toHaveLength(2);
    });

    test('repeats stop at local midnight even on the last row of a page', () => {
        // Given - the same act on either side of midnight, out of order
        const act = { call: 'start', who: 'machines.start' };
        const late = entry(new Date(2026, 2, 29, 23, 59).getTime(), act);
        const early = entry(new Date(2026, 2, 29, 0, 1).getTime(), act);
        const prior = entry(early.at - 120_000, act);
        const lines = [early, prior, late];

        // Then - the first page keeps the whole run and the next day has its own title
        expect(pagedOf(lines, NOW, 1)).toStrictEqual({
            days: [{ title: 'Mar 29, 2026', rows: [{ entry: late, again: [early] }] }],
            more: true,
        });
        expect(grouped(lines, NOW)).toStrictEqual([
            { title: 'Mar 29, 2026', lines: [late, early] },
            { title: 'Mar 28, 2026', lines: [prior] },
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
            lines.filter(matching(query, NOW)).map((one) => one.what);

        // Then - each filter narrows, and an empty rule is none
        expect(kept({})).toStrictEqual(['a', 'b', 'c', 'd']);
        expect(kept({ machine: 'web-server' })).toStrictEqual(['b']);
        expect(kept({ rule: '0' })).toStrictEqual(['d']);
        expect(kept({ night: '1', result: 'retried' })).toStrictEqual(['c']);
        expect(kept({ result: 'done' })).toStrictEqual(['a', 'b', 'd']);
    });

    test('the filter of a machine leaves out another Mac linked under its name, and offers no such Mac', () => {
        // Given - a machine restarted, a Mac of its name linked, and a Mac of another name
        const lines = [
            entry(1, { what: 'a', where: 'dev', who: 'machines.restart' }),
            entry(2, { what: 'b', where: 'dev', who: 'devices.link' }),
            entry(3, { what: 'c', where: 'studio', who: 'devices.link' }),
        ];

        // Then - the machine's own line, and the machine alone to choose
        expect(
            lines.filter(matching({ machine: 'dev' }, NOW)).map((one) => one.what),
        ).toStrictEqual(['a']);
        expect([...targetsOf(lines, new Set(), true)]).toStrictEqual(['dev']);
    });

    test('an act done again right after itself is one row, and only the rows asked for are formed', () => {
        // Given - three cancels in a row, a start, then a cancel, all of one day
        const calls = ['cancel', 'cancel', 'cancel', 'start', 'cancel'];
        const lines = calls.map((call, at) =>
            entry(NOW - at * 60_000, { call, who: `operations.${call}` }),
        );
        const rowsOf = (most: number) => {
            const { days, more } = pagedOf(lines, NOW, most);
            return [days.flatMap((day) => day.rows.map((row) => row.again.length)), more];
        };

        // Then - the run is one row with its two others, and the last waits when two are asked
        expect(rowsOf(40)).toStrictEqual([[2, 0, 0], false]);
        expect(rowsOf(2)).toStrictEqual([[2, 0], true]);
    });

    test('the lines of a machine are those on it and those it asked', () => {
        // Given - an act on dev, one dev asked, and one of neither
        const entries = [
            entry(NOW, { what: 'on', where: 'dev', who: 'machines.stop' }),
            entry(NOW, { ...by('dev@20261130T000000Z'), what: 'asked', where: 'lab' }),
            entry(NOW, { what: 'neither', where: 'lab', who: 'machines.stop' }),
        ];

        // Then - the filter keeps two, and offers dev even when no act was on it
        const kept = entries.filter(matching({ machine: 'dev' }, NOW));
        expect(kept.map(({ what }) => what)).toStrictEqual(['on', 'asked']);
        expect([...targetsOf(entries.slice(1), new Set(), true)].toSorted()).toStrictEqual([
            'dev',
            'lab',
        ]);
    });
});
