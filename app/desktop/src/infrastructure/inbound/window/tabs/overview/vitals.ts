import type { Series } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { gb, NB, stamp } from '../../../../../application/fleet/said.ts';
import { idOf, isRunning } from '../../pages/machine/machine.ts';
import type { Seat } from '../../pages/machine/machine.ts';
import { latest, threshold } from '../../parts/activity.ts';
import type { Around, Body } from './body.ts';

const num = (value: number): string => String(Number(value.toFixed(1)));
const pct = (value: number): string => `${String(Math.round(value))}${NB}%`;

export function lastSeen(around: Around): string | undefined {
    const seen = servedOf(around.seat.device.lastSeen);
    return around.seat.device.reach === 'away' && seen !== undefined
        ? `Last checked ${stamp(seen, around.now)}`
        : undefined;
}

// value: a spark keeps every other bar of its series, each at least 6 % high, neutral without a core count.
function sparkOf(
    series: Series,
    high: boolean,
): readonly { readonly height: number; readonly high: boolean }[] {
    return series.bars
        .filter((_, at) => at % 2 === 0)
        .map((value) => ({
            height: Math.max(6, (value / series.max) * 100),
            high: high && value > threshold(series),
        }));
}

export const place = (seat: Seat) => (seat.kind === 'device' ? seat.device : seat.machine);

export function cpuOf(around: Around): Body {
    const cpus = around.cpu?.cores ?? servedOf(place(around.seat).cpus);
    const cores = cpus === undefined ? {} : { line: `${String(cpus)} cores` };
    const last = latest(around.cpu);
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
    const size =
        servedOf(place(around.seat).memory) ??
        (around.memory?.max === 0 ? undefined : around.memory?.max);
    if (size === undefined) {
        return { kind: 'figure' };
    }
    const last = latest(around.memory);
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
        line:
            around.seat.kind === 'device' ? 'In use' : `held for it on ${around.seat.device.name}`,
        ...(around.memory === undefined ? {} : { spark: sparkOf(around.memory, false) }),
        unit: `of ${gb(size)}`,
    };
}

// value: a disk is amber once 85 % of it is used; its line then gives way to the need that says it.
const FULL = 0.85;

export function diskOf(around: Around): Body {
    const [free, total] = [
        around.cpu?.disk?.free ?? servedOf(place(around.seat).diskFree),
        around.cpu?.disk?.total ?? servedOf(place(around.seat).disk),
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
