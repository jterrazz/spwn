import { FULL } from '../../../../../application/fleet/kept.ts';
import type { Series } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { gb, percent, stamp, usedGb } from '../../../../../application/fleet/said.ts';
import { idOf, isRunning } from '../../pages/machine/machine.ts';
import type { Seat } from '../../pages/machine/machine.ts';
import {
    diskIn,
    knownOf,
    lastReadOf,
    latest,
    overloadNeeded,
    sinceOf,
    sparkOf,
    strainOf,
} from '../../parts/activity.ts';
import type { Around, Body } from './body.ts';

const num = (value: number): string => String(Number(value.toFixed(1)));

// value: when a Mac that is away was last read, said once for all its page shows.
export function lastSeen({ device }: Seat, now: number): string | undefined {
    const seen = servedOf(device.lastSeen);
    return device.reach === 'away' && seen !== undefined
        ? `Last checked ${stamp(seen, now)}`
        : undefined;
}

export const place = (seat: Seat) => (seat.kind === 'device' ? seat.device : seat.machine);

// invariant: a load read after its Mac was last seen is no reading of it, so none is shown.
function knownLoad({ cpu, seat }: Around): Body {
    const { at, value } = cpu?.sample ?? {};
    const seen = servedOf(seat.device.lastSeen);
    return at === undefined || value === undefined || seen === undefined || at > seen
        ? { kind: 'figure' }
        : { figure: percent(value), kind: 'figure' };
}

export function cpuOf(around: Around): Body {
    const cpus = around.cpu?.cores ?? servedOf(place(around.seat).cpus);
    const cores = cpus === undefined ? {} : { line: `${String(cpus)} cores` };
    if (around.seat.device.reach === 'away') {
        return knownLoad(around);
    }
    if (!isRunning(around.seat) || around.state.key === 'silent') {
        return {
            kind: 'figure',
            ...(around.state.key === 'stopped' ? { line: 'Stopped' } : {}),
        };
    }
    if (around.cpu === undefined) {
        return { kind: 'figure', ...cores };
    }
    return {
        ...currentOf(around, around.cpu, cores.line),
        spark: sparkOf(around.cpu, true),
        ...(around.cpu.cores === undefined ? { unscaled: true } : {}),
    };
}

// value: the last figure read, dated, or that there is none.
const missing = (
    series: Series,
    now: number,
    said: (value: number) => { readonly figure: string; readonly unit: string },
) => {
    const line = lastReadOf(series, now);
    const known = knownOf(series);
    if (known !== undefined && line !== undefined) {
        return { ...said(known.value), line };
    }
    return { figure: 'No reading', verdict: true, ...(line === undefined ? {} : { line }) };
};

function currentOf(
    around: Around,
    series: Series,
    cores: string | undefined,
): Extract<Body, { kind: 'figure' }> {
    const last = latest(series);
    const strain = strainOf(series, overloadNeeded(around.needs, idOf(around.seat)));
    if (last === undefined || strain === undefined) {
        return {
            kind: 'figure',
            ...missing(series, around.now, (value) => ({
                figure: String(Math.round(value)),
                unit: '%',
            })),
        };
    }
    const since = strain === 'Overloaded' ? sinceOf(series, around.now) : undefined;
    const line = [since, cores].filter((one) => one !== undefined).join(' · ');
    return {
        figure: String(Math.round(last)),
        kind: 'figure',
        ...(line === '' ? {} : { line }),
        strain,
        unit: '%',
    };
}

function memorySize(around: Around) {
    return (
        servedOf(place(around.seat).memory) ??
        (around.memory?.max === 0 ? undefined : around.memory?.max)
    );
}

export function memoryOf(around: Around): Body {
    const size = memorySize(around);
    if (size === undefined) {
        return { kind: 'figure' };
    }
    const last = latest(around.memory);
    if (!isRunning(around.seat)) {
        const away = around.seat.device.reach === 'away';
        return {
            figure: String(size),
            kind: 'figure',
            ...(away ? {} : { line: 'Holds nothing while stopped' }),
            unit: 'GB when it runs',
        };
    }
    const spark =
        around.memory && around.memory.max > 0 ? { spark: sparkOf(around.memory, false) } : {};
    if (last === undefined && around.memory) {
        return {
            kind: 'figure',
            ...missing(around.memory, around.now, (value) => ({
                figure: usedGb(value),
                unit: `of ${gb(size)}`,
            })),
            ...spark,
        };
    }
    return {
        ...(last === undefined ? {} : { figure: usedGb(last) }),
        kind: 'figure',
        line:
            around.seat.kind === 'device' ? 'In use' : `held for it on ${around.seat.device.name}`,
        ...spark,
        unit: `of ${gb(size)}`,
    };
}

const freeing = (around: Around): boolean =>
    around.needs.some(
        (one) =>
            one.machine === idOf(around.seat) &&
            one.resolution.kind === 'act' &&
            one.resolution.call.name === 'storage.free',
    );

// value: the share of the disk in use, which gives way to a need that already says it is full.
function usedLine(around: Around, used: number): { readonly line?: string } {
    return used >= FULL && freeing(around) ? {} : { line: `${percent(used * 100)} used` };
}

function storageOf({ cpu, now, seat }: Around) {
    const disk = diskIn(cpu);
    return {
        dated: disk?.at === undefined ? undefined : lastReadOf(cpu, now),
        free: disk?.free ?? servedOf(place(seat).diskFree),
        total: disk?.total ?? servedOf(place(seat).disk),
    };
}

export function diskOf(around: Around): Body {
    const { dated, free, total } = storageOf(around);
    if (free === undefined || total === undefined) {
        return { kind: 'figure' };
    }
    const used = 1 - free / total;
    return {
        bar: { warn: used >= FULL, width: used * 100 },
        figure: num(free),
        kind: 'figure',
        ...(dated === undefined ? usedLine(around, used) : { line: dated }),
        unit: `GB free of ${gb(total)}`,
    };
}
