import { day, NB } from '../../../../../application/fleet/said.ts';

// value: how long ago an instant was, as the demo says it (util.js `ago`): now, seconds, minutes, hours, then the day.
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

export function pct(value: number): string {
    return `${Math.round(value)}${NB}%`;
}

// invariant: under "Spawn a computer" the job is the name: "Software developer", never "Software developer's computer".
export function jobName(name: string): string {
    return name.replace(/(?<own>['’]s)? computer$/u, '');
}

export function capitalised(said: string): string {
    return `${said.charAt(0).toUpperCase()}${said.slice(1)}`;
}
