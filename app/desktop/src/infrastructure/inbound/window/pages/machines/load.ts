import type { Series } from '../../../../../application/fleet/model.ts';
import type { Served } from '../../../../../application/fleet/read.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { gb, NB } from '../../../../../application/fleet/said.ts';
import { latest, sparkOf, strainOf } from '../../parts/activity.ts';
import type { Bar, Strain } from '../../parts/activity.ts';

// value: a meter of the Load column: the share it fills, whether it is past its threshold, and the value its tooltip
// value: says; none when the value is unmeasured, drawn as an empty track.
export type Gauge = { readonly high: boolean; readonly share: number; readonly text: string };

export type Cpu = {
    readonly bars: readonly Bar[];
    readonly since?: number;
    readonly strain: Strain;
    readonly value: number;
};

export type Load = {
    readonly cpu: Cpu | undefined;
    readonly disk: Gauge | undefined;
    readonly memory: Gauge | undefined;
};

// value: the thresholds a meter turns amber past (UI-SPEC §5 meter; the disk at the need "its disk is 86 % full").

export const MEMORY_HIGH = 0.9;
const DISK_HIGH = 0.85;

// value: the bars of a CPU spark: every other bar of the series, the last 16 (the demo's `spark(n, 'cpu', 1)`).
const SPARK_BARS = 16;

const num = (value: number): string => String(Number(value.toFixed(1)));

export const pct = (value: number): string => `${String(Math.round(value))}${NB}%`;

export function gauge(
    used: number | undefined,
    total: number | undefined,
    high: number,
): Gauge | undefined {
    if (used === undefined || total === undefined || total <= 0) {
        return undefined;
    }
    return {
        high: used / total > high,
        share: used / total,
        text: `${num(Math.round(used))} / ${gb(total)}`,
    };
}

export function cpuOf(series: Series | undefined, needed = false): Cpu | undefined {
    const [value, strain] = [latest(series), strainOf(series, needed)];
    if (series === undefined || value === undefined || strain === undefined) {
        return undefined;
    }
    const since = strain === 'Overloaded' ? series.sample?.since : undefined;
    return {
        bars: sparkOf(series, true).slice(-SPARK_BARS),
        ...(since === undefined ? {} : { since }),
        strain,
        value,
    };
}

export function diskOf(disk: Served<number>, free: Served<number>): Gauge | undefined {
    const [size, left] = [servedOf(disk), servedOf(free)];
    return gauge(
        size === undefined || left === undefined ? undefined : size - left,
        size,
        DISK_HIGH,
    );
}
