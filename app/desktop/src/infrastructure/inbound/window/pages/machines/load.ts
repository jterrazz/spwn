import { FULL } from '../../../../../application/fleet/kept.ts';
import type { Series } from '../../../../../application/fleet/model.ts';
import type { Served } from '../../../../../application/fleet/read.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { gb, usedGb } from '../../../../../application/fleet/said.ts';
import { knownOf, latest, sparkOf, strainOf } from '../../parts/activity.ts';
import type { Bar, Strain } from '../../parts/activity.ts';

// value: a meter of the Load column: the share it fills, whether it is past its threshold, and the value its tooltip
// value: says; none when the value is unmeasured, drawn as a dash.
// value: `read` is when, for a figure that is no longer current.
export type Gauge = {
    readonly high: boolean;
    readonly read?: number;
    readonly share: number;
    readonly text: string;
};

export type Cpu = {
    readonly bars: readonly Bar[];
    readonly read?: number;
    readonly since?: number;
    // value: none for a figure that is no longer current: no verdict stands on it.
    readonly strain: Strain | undefined;
    readonly value: number;
};

export type Load = {
    readonly cpu: Cpu | undefined;
    readonly disk: Gauge | undefined;
    readonly memory: Gauge | undefined;
};

// value: the share of its memory a meter turns amber past; a disk turns at `FULL`.
export const MEMORY_HIGH = 0.9;

// value: the bars of a CPU spark: every other bar of the series, the last 16 (the demo's `spark(n, 'cpu', 1)`).
const SPARK_BARS = 16;

export function gauge(
    used: number | undefined,
    total: number | undefined,
    high: number,
    read?: number,
): Gauge | undefined {
    if (used === undefined || total === undefined || total <= 0) {
        return undefined;
    }
    return {
        high: used / total > high,
        ...(read === undefined ? {} : { read }),
        share: used / total,
        text: `${usedGb(used)} / ${gb(total)}`,
    };
}

export function cpuOf(series: Series | undefined, needed = false): Cpu | undefined {
    const [value, strain] = [latest(series), strainOf(series, needed)];
    if (series === undefined) {
        return undefined;
    }
    const known = knownOf(series);
    if (known !== undefined) {
        return {
            bars: sparkOf(series, true).slice(-SPARK_BARS),
            read: known.at,
            strain: undefined,
            value: known.value,
        };
    }
    if (value === undefined || strain === undefined) {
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

export function diskOf(
    disk: Served<number>,
    free: Served<number>,
    read?: number,
): Gauge | undefined {
    const [size, left] = [servedOf(disk), servedOf(free)];
    return gauge(
        size === undefined || left === undefined ? undefined : size - left,
        size,
        FULL,
        read,
    );
}
