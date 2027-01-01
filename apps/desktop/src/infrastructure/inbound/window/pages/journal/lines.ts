import type { Device, JournalEntry, Rules } from '../../../../../application/fleet/model.ts';
import type { Read, Served } from '../../../../../application/fleet/read.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import type { Query } from '../../../../../application/routes/route.ts';
import { askerIn, description, machineIn } from '../../parts/recorded.tsx';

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

export type Group = { readonly lines: readonly JournalEntry[]; readonly title: string };

// invariant: the window dates the night by the last completed 21:00–05:00 UTC interval.
// The demo supplies its own explicit group membership.
export function lastNight(now: number): (entry: JournalEntry) => boolean {
    const end = nightOf(now) + 2 * HOUR;
    return (entry) => entry.night ?? (entry.at >= end - 8 * HOUR && entry.at < end);
}

// value: the day a line is under, as its title says it.
function dayOf(now: number): (entry: JournalEntry) => string {
    const today = new Date(now);
    const yesterday = new Date(now);
    yesterday.setDate(today.getDate() - 1);
    const [present, before] = [today.toDateString(), yesterday.toDateString()];
    let previous: undefined | { day: string; title: string };
    return (entry) => {
        const date = new Date(entry.at);
        const day = date.toDateString();
        if (day === present) {
            return 'Today';
        }
        if (day === before) {
            return 'Yesterday';
        }
        if (previous?.day === day) {
            return previous.title;
        }
        const title = date.toLocaleDateString('en', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
        previous = { day, title };
        return title;
    };
}

const newestOf = (entries: readonly JournalEntry[]) => entries.toSorted((a, b) => b.at - a.at);

// value: how many lines a short list shows, and how many of machines beside them.
const LATEST = 3;

// invariant: a short list keeps its room for the lines no machine asked. The acts of machines are bounded beside them,
// invariant: and what a machine was refused is on the Journal page alone.
export function latestOf(entries: readonly JournalEntry[]): readonly JournalEntry[] {
    const newest = newestOf(entries);
    return newestOf([
        ...newest.filter((one) => one.asker === undefined).slice(0, LATEST),
        ...newest
            .filter((one) => one.asker !== undefined && one.result !== 'refused')
            .slice(0, LATEST),
    ]);
}

export function grouped(entries: readonly JournalEntry[], now: number): readonly Group[] {
    return Array.from(Map.groupBy(newestOf(entries), dayOf(now)), ([title, lines]) => ({
        title,
        lines,
    }));
}

// value: an act and those just before it that say the same, newest first; a day of them under its title.
type Row = { readonly again: readonly JournalEntry[]; readonly entry: JournalEntry };
export type Day = { readonly rows: readonly Row[]; readonly title: string };

const repeats = (entry: JournalEntry, before: JournalEntry): boolean =>
    entry.call !== undefined &&
    before.call !== undefined &&
    entry.asker?.creation === before.asker?.creation &&
    description(entry) === description(before);

// invariant: only as many rows as the page shows are read from the lines, however long the journal; `more` says that
// invariant: there are others.
export function pagedOf(
    entries: readonly JournalEntry[],
    now: number,
    most: number,
): { readonly days: readonly Day[]; readonly more: boolean } {
    const titleOf = dayOf(now);
    const days: { rows: { again: JournalEntry[]; entry: JournalEntry }[]; title: string }[] = [];
    let count = 0;
    for (const entry of newestOf(entries)) {
        const title = titleOf(entry);
        const day = days.at(-1);
        const last = day?.title === title ? day.rows.at(-1) : undefined;
        if (last !== undefined && repeats(last.entry, entry)) {
            last.again.push(entry);
            continue;
        }
        if (count === most) {
            return { days, more: true };
        }
        count += 1;
        const row = { again: [], entry };
        if (day?.title === title) {
            day.rows.push(row);
        } else {
            days.push({ rows: [row], title });
        }
    }
    return { days, more: false };
}

export function matching(query: Query, now: number): (line: JournalEntry) => boolean {
    const within = lastNight(now);
    const [machine, rule, result, night] = [query.machine, query.rule, query.result, query.night];
    return (line) =>
        (machine === undefined || [machineIn(line), askerIn(line)].includes(machine)) &&
        (rule === undefined || String(line.rule) === rule) &&
        (result === undefined || result === (line.result ?? 'done')) &&
        (night === undefined || within(line));
}

export function without(query: Query, key: string): Query {
    return Object.fromEntries(Object.entries(query).filter(([name]) => name !== key));
}

export function rulesOf(read: Read<Served<Rules>>): readonly (readonly [string, string])[] {
    if (read.kind !== 'read' || isUnserved(read.value)) {
        return [];
    }
    return read.value.rules.map((rule, at): readonly [string, string] => [
        rule.id ?? String(at),
        rule.sentence.replace(/\.$/u, ''),
    ]);
}

export function knownOf(devices: Read<readonly Device[]>): ReadonlySet<string> {
    return new Set(
        devices.kind === 'read'
            ? devices.value.flatMap((device) => [
                  device.id,
                  ...(isUnserved(device.machines) ? [] : device.machines.map((one) => one.id)),
              ])
            : [],
    );
}

export const RESULTS: readonly (readonly [string, string])[] = [
    ['done', 'Done'],
    ['retried', 'Retried'],
];

export const ENGINE_RESULTS: readonly (readonly [string, string])[] = [
    ['done', 'Done'],
    ['refused', 'Refused'],
    ['failed', 'Failed'],
];

export function targetsOf(
    entries: readonly JournalEntry[],
    known: ReadonlySet<string>,
    engine: boolean,
): Set<string> {
    return new Set(
        entries
            .flatMap((one) => [machineIn(one), askerIn(one) ?? ''])
            .filter((one) => one !== '' && (engine || known.has(one) || one.startsWith('tmp-'))),
    );
}
