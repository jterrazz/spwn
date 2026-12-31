import { gigabytes, heldBy, spared } from './holders.ts';
import type { Holder } from './holders.ts';

// value: the last thing a person asked of a machine: that it run, or that it be stopped; none where neither was asked.
export type Word = 'running' | 'stopped';

const minute = 60_000;

// value: how long is waited after each of the first tries before the next, in milliseconds: the first is made at once.
const waits = [minute, 5 * minute, 15 * minute, 30 * minute] as const;

// value: the tries made close together, after which its owner is told once; from then on it is tried every hour.
export const closeTries = waits.length + 1;
const every = 60 * minute;

// value: how long a machine stays up before what was tried of it is forgotten, in milliseconds.
const steady = 10 * minute;

// value: how often the machines are looked at, in milliseconds.
export const lookEvery = minute;

// value: what is remembered of a machine kept running: the tries since it last stayed up, when the next is due, why the
// last one failed or what one waits for, whether its owner was told, and since when it is seen running.
export type Tried = {
    readonly due: number;
    readonly told: boolean;
    readonly tries: number;
    readonly up?: number;
    readonly waits?: string;
    readonly why?: string;
};

export const untried: Tried = { due: Number.NEGATIVE_INFINITY, told: false, tries: 0 };

// invariant: a machine seen running long enough owes nothing of what was tried before; until then its tries stand, so
// one that starts and dies again is not tried without end at the first pace.
export function seenUp(before: Tried, at: number): Tried {
    const { waits: _, ...tried } = before;
    const up = before.up ?? at;
    return at - up >= steady ? { ...untried, up } : { ...tried, up };
}

// invariant: a clock set back never holds a try further away than the longest wait.
export function isDue({ due }: Tried, at: number): boolean {
    return at >= due || due - at > every;
}

// value: a machine seen stopped: it is up no longer, and what was tried of it stands.
export function seenDown(before: Tried): Tried {
    const { up: _, ...tried } = before;
    return tried;
}

// invariant: each try is counted whether the machine started or not, and the next is due from its end.
export function triedAt(before: Tried, at: number, why: string | undefined): Tried {
    const tries = before.tries + 1;
    return {
        due: at + (waits[tries - 1] ?? every),
        told: before.told,
        tries,
        ...(why === undefined ? {} : { why }),
    };
}

// value: whether a machine seen stopped was tried enough for its owner to be told.
export function spent(tried: Tried): boolean {
    return tried.tries >= closeTries;
}

// value: the Mac as a start nobody watches reads it: whether it draws from its battery and what is left of it, in
// percent, and the memory it has, in megabytes; either none when it could not be read.
export type Ground = {
    readonly memory?: number | undefined;
    readonly power?: undefined | { readonly battery: boolean; readonly percent: number };
};

// value: the charge at or under which nothing is started on a battery, in percent.
const lowest = 20;

// invariant: a start nobody watches waits while the Mac runs on a low battery, while the machines that run and this one
// would leave the Mac less than its own share of memory, and while either could not be read. A wait is no try. With no
// other machine that runs it starts whatever its size, as one its owner starts does.
export function waitsFor(
    ground: Ground,
    given: {
        readonly running: readonly Holder[];
        readonly wanted: number | undefined;
    },
): string | undefined {
    const { memory, power } = ground;
    if (power === undefined) {
        return 'whether this Mac is plugged in could not be read';
    }
    if (power.battery && power.percent <= lowest) {
        return `this Mac is on its battery, at ${String(lowest)}% or less`;
    }
    if (given.running.length === 0) {
        return undefined;
    }
    const sizes = [...given.running.map((one) => one.size), given.wanted];
    if (memory === undefined || sizes.includes(undefined)) {
        return 'the memory of this Mac or of its machines could not be read';
    }
    const asked = sizes.reduce<number>((sum, one) => sum + (one ?? 0), 0);
    if (asked + spared <= memory) {
        return undefined;
    }
    const held = heldBy(given.running);
    return `too little memory: with it, the machines would take ${gigabytes(asked)} of the ${gigabytes(memory)} of this Mac, which keeps ${gigabytes(spared)} for itself${held === '' ? '' : `; ${held}`}`;
}

const drawing = /^Now drawing from '(?<source>[^']+)'/mu;
const charge = /\t(?<percent>\d{1,3})%;/u;

// invariant: a Mac on its battery whose charge is not said is not read; one on any other source needs no charge.
export function powerOf(output: string): Ground['power'] {
    const source = drawing.exec(output)?.groups?.source;
    if (source === undefined) {
        return undefined;
    }
    const percent = charge.exec(output)?.groups?.percent;
    if (source !== 'Battery Power') {
        return { battery: false, percent: 100 };
    }
    return percent === undefined ? undefined : { battery: true, percent: Number(percent) };
}

export function memoryOf(output: string): number | undefined {
    const said = /^(?<bytes>[1-9]\d*)\s*$/u.exec(output)?.groups?.bytes;
    return said === undefined ? undefined : Number(said) / 1_048_576;
}

// value: why a machine kept running is not up, as far as its tries tell; empty before the first.
export function reasonOf({ tries, why }: Tried): string {
    if (tries === 0) {
        return '';
    }
    return why === undefined
        ? 'it started, then stopped again by itself'
        : `its last start failed: ${why}`;
}
