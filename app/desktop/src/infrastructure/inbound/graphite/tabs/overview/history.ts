import type { JournalEntry } from '../../../../../application/fleet/model.ts';
import { day, NB } from '../../../../../application/fleet/said.ts';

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

export type Group = { readonly entries: readonly JournalEntry[]; readonly name: string };

// invariant: a place's last lines, newest first, grouped Since last night, Last night, then Earlier.
export function historyOf(
    journal: readonly JournalEntry[],
    id: string,
    now: number,
): readonly Group[] {
    const night = nightOf(now);
    const lines = journal
        .filter((one) => one.where === id)
        .toSorted((a, b) => b.at - a.at)
        .slice(0, LINES);
    const groups: readonly (readonly [string, (one: JournalEntry) => boolean])[] = [
        ['Since last night', (one) => one.at > night + HOUR && !one.night],
        ['Last night', (one) => one.night],
        ['Earlier', (one) => one.at <= night + HOUR && !one.night],
    ];
    return groups
        .map(([name, kept]) => ({ entries: lines.filter(kept), name }))
        .filter((group) => group.entries.length > 0);
}

// value: how long ago a line was, under a day; its day past that.
export function ago(ms: number, at: number): string {
    if (ms < 5000) {
        return 'now';
    }
    if (ms < 60_000) {
        return `${String(Math.round(ms / 1000))}${NB}s ago`;
    }
    if (ms < HOUR) {
        return `${String(Math.round(ms / 60_000))}${NB}min ago`;
    }
    return ms < DAY ? `${String(Math.round(ms / HOUR))}${NB}h ago` : day(at);
}
