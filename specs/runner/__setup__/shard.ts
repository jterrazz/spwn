import type { HostClass } from './suites.ts';

export interface Host {
    readonly classes: readonly HostClass[];
    readonly cores: number;
    readonly load: number;
    readonly name: string;
}

export interface Job {
    readonly class: HostClass;
    readonly heavy: boolean;
    readonly id: string;
    readonly seconds: number;
}

export interface Placed {
    readonly end: number;
    readonly heavy: boolean;
    readonly host: string;
    readonly id: string;
    readonly start: number;
}

export interface Plan {
    readonly placed: readonly Placed[];
    readonly unplaced: readonly string[];
}

// value: the cores of bench 4, on which a suite's seconds are measured; a host's free cores scale them.
const measuredOn = 8;

function speedOf(host: Host): number {
    return Math.max(1, host.cores - host.load) / measuredOn;
}

const hostClasses = new Set<string>(['linux-any', 'linux-marked', 'macos-marked']);

// value: a host string as the hub writes it, `<name>:<cores>:<load1>:<class>[+<class>]`.
export function hostOf(text: string): Host {
    const [name = '', cores = '0', load = '0', classes = ''] = text.split(':');
    return {
        classes: classes.split('+').filter((one): one is HostClass => hostClasses.has(one)),
        cores: Number(cores),
        load: Number(load),
        name,
    };
}

interface Slot {
    readonly busy: { end: number; start: number }[];
    readonly host: Host;
}

// value: the earliest moment from `after` at which a host is free for `length` seconds, between its busy spans.
function firstGap(slot: Slot, after: number, length: number): number {
    let start = after;
    for (const span of slot.busy.toSorted((a, b) => a.start - b.start)) {
        if (start + length <= span.start) {
            return start;
        }
        start = Math.max(start, span.end);
    }
    return start;
}

function best(
    slots: readonly Slot[],
    job: Job,
    after: number,
): undefined | { end: number; slot: Slot; start: number } {
    let chosen: undefined | { end: number; slot: Slot; start: number };
    for (const slot of slots.filter((one) => one.host.classes.includes(job.class))) {
        const length = job.seconds / speedOf(slot.host);
        const start = firstGap(slot, after, length);
        const end = start + length;
        if (chosen === undefined || end < chosen.end) {
            chosen = { end, slot, start };
        }
    }
    return chosen;
}

// invariant: the heavy jobs are placed first, longest first, as one chain across every host, so no two heavy jobs run
// at once on the hosts of one mini; then the light ones, longest first, each in the first gap of the host of its class
// that ends it earliest at that host's free cores. A job no host of its class can take is named in `unplaced`.
export function shard(jobs: readonly Job[], hosts: readonly Host[]): Plan {
    const slots: Slot[] = hosts.map((host) => ({ busy: [], host }));
    const placed: Placed[] = [];
    const unplaced: string[] = [];
    let heavyFree = 0;
    const ordered = [...jobs].toSorted(
        (a, b) =>
            Number(b.heavy) - Number(a.heavy) || b.seconds - a.seconds || a.id.localeCompare(b.id),
    );
    for (const job of ordered) {
        const chosen = best(slots, job, job.heavy ? heavyFree : 0);
        if (chosen === undefined) {
            unplaced.push(job.id);
            continue;
        }
        chosen.slot.busy.push({ end: chosen.end, start: chosen.start });
        heavyFree = job.heavy ? chosen.end : heavyFree;
        placed.push({
            end: chosen.end,
            heavy: job.heavy,
            host: chosen.slot.host.name,
            id: job.id,
            start: chosen.start,
        });
    }
    return {
        placed: placed.toSorted((a, b) => a.start - b.start || a.host.localeCompare(b.host)),
        unplaced,
    };
}
