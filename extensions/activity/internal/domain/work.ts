// value: how many samples in a row a machine must be over the limit to be said overloaded.
export const streak = 3;

// value: the system a machine runs, as the meter that read it says it.
export type System = 'linux' | 'macos';

export const linux: System = 'linux';
export const macos: System = 'macos';

// value: a size in bytes: what is used of a whole.
export type Size = { readonly total: number; readonly used: number };

// value: what one reading of a machine found: its system, the share of its processors its load keeps busy in whole
// percent, its memory used and the disk its data is on; then the bytes its disks wrote and its network received since
// it started, which only a second reading turns into a rate.
export type Reading = {
    readonly busy: number;
    readonly disk: Size;
    readonly memory: Size;
    readonly received: number;
    readonly system: System;
    readonly written: number;
};

// value: the name `uname -s` says of each kernel a meter reads.
export const kernels: ReadonlyMap<string, System> = new Map([
    ['Linux', linux],
    ['Darwin', macos],
]);

const whole = /^[+-]?\d+$/u;
const biggest = 2n ** 63n - 1n;

function fields(line: string): string[] {
    return line.split(/\s+/u).filter((word) => word !== '');
}

function integer(said: string): number | undefined {
    if (!whole.test(said)) {
        return undefined;
    }
    const held = BigInt(said);
    return held > biggest || held < -biggest - 1n ? undefined : Number(held);
}

function sum(counts: Iterable<number>): number {
    let total = 0;
    for (const count of counts) {
        total += count;
    }
    return total;
}

// invariant: a kernel is told by the name `uname -s` says, and by nothing else; a name no meter reads is not read.
export function kernel(said: string): System {
    const named = said.trim();
    const system = kernels.get(named);
    if (system === undefined) {
        throw new Error(`the machine runs a kernel no meter reads: ${named}`);
    }
    return system;
}

function partition(name: string, devices: ReadonlyMap<string, number>): boolean {
    return [...devices.keys()].some((other) => other !== name && name.startsWith(other));
}

// invariant: what the disks of a Linux kernel wrote is read from `/proc/diskstats`: the seventh count of each device,
// in sectors of 512 bytes, summed over the disks alone. A loop device, a device of RAM, one the mapper makes, and a
// partition, a device whose name extends the name of another, are not counted, so no byte is counted twice. A line
// that is not a device, or a count that is no number, is not read.
export function diskstats(said: string): number {
    const refused = new Error('the machine did not say what its disks wrote');
    const written = new Map<string, number>();
    for (const line of said.trim().split('\n')) {
        const found = fields(line);
        const sectors = found.length < 10 ? undefined : integer(found[9] ?? '');
        if (sectors === undefined || sectors < 0) {
            throw refused;
        }
        written.set(found[2] ?? '', sectors);
    }
    const counted = [...written].filter(
        ([name]) =>
            !name.startsWith('loop') &&
            !name.startsWith('ram') &&
            !name.startsWith('dm-') &&
            !partition(name, written),
    );
    return sum(counted.map(([, sectors]) => sectors * 512));
}

// invariant: what the network of a Linux kernel received is read from `/proc/net/dev`: the first count after the name
// of each interface, in bytes, summed over every interface but the loopback. A table with no interface, or a count
// that is no number, is not read.
export function netDev(said: string): number {
    const refused = new Error('the machine did not say what its network received');
    let total = 0;
    let read = false;
    for (const line of said.split('\n')) {
        const colon = line.indexOf(':');
        const name = (colon < 0 ? line : line.slice(0, colon)).trim();
        if (colon < 0 || name.includes('|')) {
            continue;
        }
        const first = fields(line.slice(colon + 1))[0];
        const bytes = first === undefined ? undefined : integer(first);
        if (bytes === undefined || bytes < 0) {
            throw refused;
        }
        read = true;
        if (name !== 'lo') {
            total += bytes;
        }
    }
    if (!read) {
        throw refused;
    }
    return total;
}

// invariant: what the network of a Mac received is read from `netstat -ib`: the bytes in of the row of each link, the
// fifth count from the end of its line, summed over every link but the loopback; the rows of an address repeat the
// link's and are not counted. A table with no link, or a count that is no number, is not read.
export function netstat(said: string): number {
    const refused = new Error('the machine did not say what its network received');
    let total = 0;
    let read = false;
    for (const line of said.split('\n')) {
        const found = fields(line);
        if (found.length < 7 || !(found[2] ?? '').startsWith('<Link#')) {
            continue;
        }
        const bytes = integer(found[found.length - 5] ?? '');
        if (bytes === undefined || bytes < 0) {
            throw refused;
        }
        read = true;
        if (!(found[0] ?? '').startsWith('lo')) {
            total += bytes;
        }
    }
    if (!read) {
        throw refused;
    }
    return total;
}

// value: how `ioreg` names the bytes a disk driver of a Mac wrote.
const written = '"Bytes (Write)"=';

// invariant: what the disks of a Mac wrote is read from the statistics `ioreg` prints of each disk driver: its bytes
// written, summed over the drivers. A listing with no such count, or a count that is no number, is not read.
export function ioreg(said: string): number {
    const refused = new Error('the machine did not say what its disks wrote');
    const parts = said.split(written);
    if (parts.length < 2) {
        throw refused;
    }
    let total = 0;
    for (const part of parts.slice(1)) {
        const digits = /^\d*/u.exec(part)?.[0] ?? '';
        const bytes = digits === '' ? undefined : integer(digits);
        if (bytes === undefined) {
            throw refused;
        }
        total += bytes;
    }
    return total;
}

// invariant: a rate is what a count moved between two readings in a row, per second, in megabytes of a million bytes
// to a tenth. With no time between the two, or a count that went back, as after a restart, there is no rate, never a
// zero nor a negative one.
export function rate(before: number, after: number, seconds: number): number | undefined {
    if (seconds < 1 || after < before) {
        return undefined;
    }
    return Math.round((after - before) / seconds / 1e5) / 10;
}

const decimal = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/u;

// invariant: a load is the first of the three averages a kernel says, whether it writes them bare, as Linux does, or
// between braces, as a Mac does; a load that is no number, or below zero, is not read.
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

// invariant: how busy a machine is, is the share of its processors its load keeps busy, in whole percent: a machine
// with more to run than processors is over a hundred.
export function busy(of: number, count: number): number {
    return Math.round((of * 100) / count);
}

// invariant: the memory of a Linux kernel is read from `/proc/meminfo`: all of it, less what the system could hand a
// program, each in kibibytes; a total of zero, or more available than the total, is not read.
export function meminfo(said: string): Size {
    const values = new Map<string, number>();
    for (const line of said.split('\n')) {
        const colon = line.indexOf(':');
        const first = colon < 0 ? undefined : fields(line.slice(colon + 1))[0];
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

// invariant: the disk is read from the last line `df -Pk` prints: its size and what is used, the second and third
// fields, in kibibytes; a size of zero, or a use past it, is not read.
export function disk(said: string): Size {
    const refused = new Error('the machine did not say its disk');
    const lines = said.trim().split('\n');
    const found = fields(lines[lines.length - 1] ?? '');
    const size = integer(found[1] ?? '');
    const used = integer(found[2] ?? '');
    if (
        lines.length < 2 ||
        found.length < 3 ||
        size === undefined ||
        used === undefined ||
        size < 1 ||
        used < 0 ||
        used > size
    ) {
        throw refused;
    }
    return { total: size * 1024, used: used * 1024 };
}

// invariant: a sample is due when the last one is at least as old as the time between two samples; both moments are
// seconds, and the first sample is always due.
export function due(last: number, now: number, every: number): boolean {
    return now - last >= every;
}

// invariant: a sample is within a span when it is younger than the span, counted back from the newest sample kept, so
// a reading never reads the clock; the newest is always within.
export function within(at: number, newest: number, span: number): boolean {
    return newest - at < span;
}

export type Summary = { readonly mean: number; readonly peak: number };

// invariant: over the samples read, the oldest first: the highest, and the mean in whole percent. With none, there is
// neither, never a zero.
export function summary(percents: readonly number[]): Summary | undefined {
    if (percents.length === 0) {
        return undefined;
    }
    return {
        mean: Math.round(sum(percents) / percents.length),
        peak: Math.max(0, ...percents),
    };
}

// invariant: a machine is overloaded when each of its last samples, as many as the streak, was read and is over the
// limit; with fewer samples than the streak, or one of them not read, it is not.
export function overloaded(percents: readonly (number | undefined)[], limit: number): boolean {
    if (percents.length < streak) {
        return false;
    }
    return percents.slice(-streak).every((percent) => percent !== undefined && percent > limit);
}
