import type { Series } from '../../../../application/fleet/model.ts';
import type { Read, Served } from '../../../../application/fleet/read.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { stamp } from '../../../../application/fleet/said.ts';

// value: two regular sampling intervals. A new receipt does not reset a sample's age.
const FRESH = 120_000;

export function observed(read: Read<Served<Series>>, now: number): Series | undefined {
    if (read.kind !== 'read') {
        return undefined;
    }
    const series = servedOf(read.value);
    if (!series) {
        return undefined;
    }
    const { sample, disk: _disk, ...chart } = series;
    const at = sample?.at;
    if (!read.kept && at !== undefined && now - at < FRESH && at <= now) {
        return series;
    }
    return { ...chart, sample: { at, value: undefined } };
}

export function through(series: Series, now: number) {
    const at = series.sample?.at;
    return at === undefined ? 'Undated' : stamp(at, now);
}

export const latest = (series: Series | undefined) => series?.sample?.value;

export function loadState(load: number, high = false): string {
    return high ? 'Overloaded' : load >= 70 ? 'Busy' : 'Calm';
}

// invariant: each compact bar covers two samples. Leave a space if either sample was missing.
export function sparkOf(series: Series, load: boolean) {
    const gaps = new Set(series.gaps);
    return series.bars.flatMap((value, at) => {
        if (at % 2 !== 0) {
            return [];
        }
        if (gaps.has(at) || gaps.has(at + 1)) {
            return [{ height: 0, high: false }];
        }
        return [
            {
                height: Math.max(
                    6,
                    (Math.max(value, series.bars[at + 1] ?? value) / series.max) * 100,
                ),
                high:
                    load &&
                    (series.high?.some((index) => index === at || index === at + 1) ?? false),
            },
        ];
    });
}

export const barStyle = (height: number) =>
    height === 0 ? { visibility: 'hidden' as const } : { height: `${String(height)}%` };
