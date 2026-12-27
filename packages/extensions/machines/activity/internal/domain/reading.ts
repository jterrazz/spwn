import { fields, integer } from './words.ts';

// value: the system a machine runs, as the meter that read it says it.
export type System = 'linux' | 'macos';

// value: a size in bytes: what is used of a whole.
export type Size = { readonly total: number; readonly used: number };

// value: what one reading of a machine found: its system, the share of its processors its load keeps busy in whole
// percent, its memory used and the disk its data is on; then the bytes its disks wrote and its network received since
// it started, which only a second reading turns into a rate. A part the machine did not say is left out, never a zero, and
// `missing` says why, one reason a part.
export type Reading = {
    readonly busy?: number;
    readonly cores?: number;
    readonly disk?: Size;
    readonly memory?: Size;
    readonly missing?: readonly string[];
    readonly received?: number;
    readonly system: System;
    readonly written?: number;
};

// value: the name `uname -s` says of each kernel a meter reads.
export const kernels: ReadonlyMap<string, System> = new Map([
    ['Linux', 'linux'],
    ['Darwin', 'macos'],
]);

// invariant: a kernel is told by the name `uname -s` says, and by nothing else; a name no meter reads is not read.
export function kernel(said: string): System {
    const named = said.trim();
    const system = kernels.get(named);
    if (system === undefined) {
        throw new Error(`the machine runs a kernel no meter reads: ${named}`);
    }
    return system;
}

const decimal = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/u;

// invariant: a load is the first of the three averages a kernel says, bare as Linux writes them or between braces as
// a Mac does; a load that is no number, or below zero, is not read.
export function load(said: string): number {
    const first = fields(said.trim().replace(/^\{/u, ''))[0];
    if (first === undefined || !decimal.test(first) || Number(first) < 0) {
        throw new Error('the machine did not say its load');
    }
    return Number(first);
}

// invariant: a count of processors is one whole number of at least one; anything else is not read.
export function processors(said: string): number {
    const count = integer(said.trim());
    if (count === undefined || count < 1) {
        throw new Error('the machine did not say its processors');
    }
    return count;
}

// invariant: how busy a machine is, in whole percent of its processors: over a hundred with more to run than they hold.
export function busy(of: number, count: number): number {
    return Math.round((of * 100) / count);
}

// invariant: the memory of a Linux kernel is read from `/proc/meminfo`: all of it, less what the system could hand a
// program, each in kibibytes; a total of zero, or more available than the total, is not read.
export function meminfo(said: string): Size {
    const values = new Map<string, number>();
    for (const line of said.split('\n')) {
        const colon = line.indexOf(':');
        const first = colon === -1 ? undefined : fields(line.slice(colon + 1))[0];
        const kibibytes = first === undefined ? undefined : integer(first);
        if (kibibytes !== undefined) {
            values.set(line.slice(0, colon), kibibytes * 1024);
        }
    }
    const total = values.get('MemTotal');
    const available = values.get('MemAvailable');
    if (total === undefined || available === undefined || total < 1 || available > total) {
        throw new Error('the machine did not say its memory');
    }
    return { total, used: total - available };
}

// value: what a Mac is asked of its memory, in one run of `sysctl -n`: all of it in bytes, the size of a page, then the
// pages it could hand a program: free, speculative, backed by a file and purgeable.
export const macMemory: readonly string[] = [
    'hw.memsize',
    'hw.pagesize',
    'vm.page_free_count',
    'vm.page_speculative_count',
    'vm.page_pageable_external_count',
    'vm.page_purgeable_count',
];

// invariant: the memory a Mac uses is all of it less the pages it could hand a program, each value a line in the order
// of `macMemory`. A value that is not a whole number, a whole or a page of zero, or more to hand than the whole, is not
// read.
export function paged(said: string): Size {
    const refused = new Error('the machine did not say its memory');
    const lines = fields(said);
    if (lines.length !== macMemory.length) {
        throw refused;
    }
    const values = lines.map(integer);
    if (values.some((value) => value === undefined || value < 0)) {
        throw refused;
    }
    const [total = 0, page = 0, free = 0, speculative = 0, external = 0, purgeable = 0] = values;
    const available = (free + speculative + external + purgeable) * page;
    if (total < 1 || page < 1 || available > total) {
        throw refused;
    }
    return { total, used: total - available };
}

// invariant: the disk is read from the last line `df -Pk` prints: its size and what is free, the second and fourth
// fields, in kibibytes. What is used is all that is not free, since the disk of a Mac is shared by volumes this one does
// not count. A size of zero, or a use past it, is not read.
export function disk(said: string): Size {
    const refused = new Error('the machine did not say its disk');
    const lines = said.trim().split('\n');
    const found = fields(lines.at(-1) ?? '');
    const [size = -1, taken = -1, free = -1] = found.slice(1, 4).map((one) => integer(one));
    const held = [taken, free].every((one) => one >= 0 && one <= size);
    if (lines.length < 2 || size < 1 || !held) {
        throw refused;
    }
    return { total: size * 1024, used: (size - free) * 1024 };
}
