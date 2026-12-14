import type { Series } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { day, gb, hm, NB } from '../../../../../application/fleet/said.ts';
import { idOf, isRunning } from '../../pages/machine/machine.ts';
import type { Seat } from '../../pages/machine/machine.ts';
import type { Around, Body } from './body.ts';

const num = (value: number): string => String(Number(value.toFixed(1)));
const pct = (value: number): string => `${String(Math.round(value))}${NB}%`;

// value: a stamp as the demo says a time: its hour today, the day and the hour past 20 hours.
function stamp(at: number, now: number): string {
    return now - at > 20 * 3_600_000 ? `${day(at)}, ${hm(at)}` : hm(at);
}

export function lastSeen(around: Around): string | undefined {
    const seen = servedOf(around.seat.device.lastSeen);
    return around.seat.device.reach === 'away' && seen !== undefined
        ? `Last checked ${stamp(seen, around.now)}`
        : undefined;
}

// value: a spark keeps every other bar of its series, each at least 6 % high, amber past 80 % of a CPU.
function sparkOf(
    series: Series,
    high: boolean,
): readonly { readonly height: number; readonly high: boolean }[] {
    return series.bars
        .filter((_, at) => at % 2 === 0)
        .map((value) => ({
            height: Math.max(6, (value / series.max) * 100),
            high: high && value > 80,
        }));
}

export const place = (seat: Seat) => (seat.kind === 'device' ? seat.device : seat.machine);

export function cpuOf(around: Around): Body {
    const cpus = servedOf(place(around.seat).cpus);
    const cores = cpus === undefined ? {} : { line: `${String(cpus)} cores` };
    const last = around.cpu?.bars.at(-1);
    if (!isRunning(around.seat) || around.state.key === 'silent') {
        const line = around.state.key === 'stopped' ? 'Stopped' : lastSeen(around);
        return { kind: 'figure', ...(line === undefined ? {} : { line }) };
    }
    if (around.cpu === undefined || last === undefined) {
        return { kind: 'figure', ...cores };
    }
    return {
        figure: String(Math.round(last)),
        kind: 'figure',
        ...cores,
        spark: sparkOf(around.cpu, true),
        unit: '%',
    };
}

export function memoryOf(around: Around): Body {
    const size = servedOf(place(around.seat).memory);
    if (size === undefined) {
        return { kind: 'figure' };
    }
    const last = around.memory?.bars.at(-1);
    if (!isRunning(around.seat)) {
        return {
            figure: String(size),
            kind: 'figure',
            line: 'Holds nothing while stopped',
            unit: 'GB when it runs',
        };
    }
    return {
        ...(last === undefined ? {} : { figure: num(Math.round(last)) }),
        kind: 'figure',
        line: `held for it on ${around.seat.device.name}`,
        ...(around.memory === undefined ? {} : { spark: sparkOf(around.memory, false) }),
        unit: `of ${gb(size)}`,
    };
}

// value: a disk is amber once 85 % of it is used; its line then gives way to the need that says it.
const FULL = 0.85;

export function diskOf(around: Around): Body {
    const [free, total] = [
        servedOf(place(around.seat).diskFree),
        servedOf(place(around.seat).disk),
    ];
    if (free === undefined || total === undefined) {
        const line = lastSeen(around);
        return { kind: 'figure', ...(line === undefined ? {} : { line }) };
    }
    const used = 1 - free / total;
    const warn = used >= FULL;
    const freeing = around.needs.some(
        (one) =>
            one.machine === idOf(around.seat) &&
            one.resolution.kind === 'act' &&
            one.resolution.call.name === 'storage.free',
    );
    return {
        bar: { warn, width: used * 100 },
        figure: num(free),
        kind: 'figure',
        ...(warn && freeing ? {} : { line: `${pct(used * 100)} used` }),
        unit: `GB free of ${gb(total)}`,
    };
}
