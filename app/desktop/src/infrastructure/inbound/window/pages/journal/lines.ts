import type { Device, JournalEntry, Rules } from '../../../../../application/fleet/model.ts';
import type { Read, Served } from '../../../../../application/fleet/read.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import type { Query } from '../../../../../application/routes/route.ts';
import { machineIn } from '../../parts/recorded.tsx';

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

export function grouped(entries: readonly JournalEntry[], now: number): readonly Group[] {
    const today = new Date(now);
    const yesterday = new Date(now);
    yesterday.setDate(today.getDate() - 1);
    function titleOf(entry: JournalEntry): string {
        const date = new Date(entry.at);
        if (date.toDateString() === today.toDateString()) {
            return 'Today';
        }
        if (date.toDateString() === yesterday.toDateString()) {
            return 'Yesterday';
        }
        return date.toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' });
    }
    const newest = entries.toSorted((a, b) => b.at - a.at);
    return Array.from(Map.groupBy(newest, titleOf), ([title, lines]) => ({ title, lines }));
}

export function matching(query: Query, now: number): (line: JournalEntry) => boolean {
    const within = lastNight(now);
    const [machine, rule, result, night] = [query.machine, query.rule, query.result, query.night];
    return (line) =>
        (machine === undefined || machineIn(line) === machine) &&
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
            .map(machineIn)
            .filter((one) => one !== '' && (engine || known.has(one) || one.startsWith('tmp-'))),
    );
}
