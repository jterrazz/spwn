import { day, hm, NB } from '../../../../../application/fleet/said.ts';

// value: how long ago a read was, as the tab says it: "now" under 5 s, then seconds, minutes, hours, then the day.
export function ago(ms: number, now: number): string {
    if (ms < 5000) {
        return 'now';
    }
    if (ms < 60_000) {
        return `${Math.round(ms / 1000)}${NB}s ago`;
    }
    if (ms < 3_600_000) {
        return `${Math.round(ms / 60_000)}${NB}min ago`;
    }
    if (ms < 86_400_000) {
        return `${Math.round(ms / 3_600_000)}${NB}h ago`;
    }
    return day(now - ms);
}

// value: an instant as a row says it: its hour the same day, its day and hour past 20 hours.
export function stamp(at: number, now: number): string {
    return now - at > 20 * 3_600_000 ? `${day(at)}, ${hm(at)}` : hm(at);
}

export const lastChecked = (at: number, now: number): string => `Last checked ${stamp(at, now)}`;
