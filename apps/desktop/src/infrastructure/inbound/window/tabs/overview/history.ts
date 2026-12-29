import type { JournalEntry } from '../../../../../application/fleet/model.ts';
import { machineIn } from '../../parts/recorded.tsx';

// value: how many lines of its journal a machine's Overview shows.
const LINES = 3;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// value: the night the journal is grouped around: 03:00 today, or the night before when that is under two hours ago.
export function nightOf(now: number): number {
    const night = new Date(now);
    night.setHours(3, 0, 0, 0);
    const at = night.getTime();
    return now - at < 2 * HOUR ? at - DAY : at;
}

// value: the acts on a machine, whose old lines name none.
const ON_MACHINE = /^machine(?:s|file)\./u;

// value: whether some lines of the journal are of a machine they do not name.
export const isUntold = (journal: readonly JournalEntry[]): boolean =>
    journal.some(({ where, who }) => where === '' && ON_MACHINE.test(who));

export type Group = { readonly entries: readonly JournalEntry[]; readonly name: string };

// invariant: a place's last lines, newest first, grouped Since last night, Last night, then Earlier.
export function historyOf(
    journal: readonly JournalEntry[],
    id: string,
    now: number,
): readonly Group[] {
    const night = nightOf(now);
    const lines = journal
        .filter((one) => machineIn(one) === id)
        .toSorted((a, b) => b.at - a.at)
        .slice(0, LINES);
    const groups: readonly (readonly [string, (one: JournalEntry) => boolean])[] = [
        ['Since last night', (one) => one.at > night + HOUR && one.night !== true],
        ['Last night', (one) => one.night === true],
        ['Earlier', (one) => one.at <= night + HOUR && one.night !== true],
    ];
    return groups
        .map(([name, kept]) => ({ entries: lines.filter(kept), name }))
        .filter((group) => group.entries.length > 0);
}
