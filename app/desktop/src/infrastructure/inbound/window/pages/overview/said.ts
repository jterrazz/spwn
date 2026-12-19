import { NB } from '../../../../../application/fleet/said.ts';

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
