import type { JournalEntry } from '../../../../../application/fleet/model.ts';
import { day, hm, NB } from '../../../../../application/fleet/said.ts';
import type { Query } from '../../../../../application/routes/route.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// invariant: last night is the 03:00 (UTC, the zone both sides are drawn in) before now, or the one before it when it
// invariant: was under two hours ago.
export function nightOf(now: number): number {
    const date = new Date(now);
    date.setUTCHours(3, 0, 0, 0);
    const three = date.getTime();
    return now - three < 2 * HOUR ? three - DAY : three;
}

// value: how long ago, as a journal line says it under a day: now, seconds, minutes, hours; its date beyond.
export function agoOf(age: number, now: number): string {
    if (age < 5000) {
        return 'now';
    }
    if (age < 60_000) {
        return `${Math.round(age / 1000)}${NB}s ago`;
    }
    if (age < HOUR) {
        return `${Math.round(age / 60_000)}${NB}min ago`;
    }
    if (age < DAY) {
        return `${Math.round(age / HOUR)}${NB}h ago`;
    }
    return day(now - age);
}

// value: the absolute time of a line, in its tooltip: the hour, and the day too past twenty hours.
export function stamped(at: number, now: number): string {
    return now - at > 20 * HOUR ? `${day(at)}, ${hm(at)}` : hm(at);
}

export type Group = { readonly lines: readonly JournalEntry[]; readonly title: string };

// invariant: a line is of the night when it says so, since last night when it is newer than an hour past 03:00, and
// invariant: earlier otherwise; each group lists newest first, and a group with no line is not drawn.
export function grouped(entries: readonly JournalEntry[], now: number): readonly Group[] {
    const night = nightOf(now) + HOUR;
    const newest = entries.toSorted((a, b) => b.at - a.at);
    const groups: readonly Group[] = [
        {
            lines: newest.filter((one) => one.at > night && !one.night),
            title: 'Since last night',
        },
        { lines: newest.filter((one) => one.night), title: 'Last night' },
        {
            lines: newest.filter((one) => one.at <= night && !one.night),
            title: 'Earlier',
        },
    ];
    return groups.filter((group) => group.lines.length > 0);
}

// invariant: a filter of the address keeps a line when it names its machine, its rule, its result (retried, or done
// invariant: when it was not) and, for the night, when the line is of it; an absent or empty filter keeps all.
export function matching(query: Query): (line: JournalEntry) => boolean {
    const [machine, rule, result, night] = [
        query.machine,
        query.rule,
        query.result,
        query.night,
    ];
    return (line) =>
        (machine === undefined || line.where === machine) &&
        (rule === undefined || line.rule === Number(rule)) &&
        (result === undefined || (result === 'retried' ? line.result === 'retried' : line.result === undefined)) &&
        (night === undefined || line.night);
}
