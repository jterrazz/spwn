import type { Series } from '../../../../application/fleet/model.ts';

// invariant: busy already includes all processors. A gap at the end is no current reading.
export function latest(series: Series | undefined): number | undefined {
    return series === undefined || series.gaps?.includes(series.bars.length - 1) === true
        ? undefined
        : series.bars.at(-1);
}

export const threshold = (series: Series): number => (series.cores === undefined ? Infinity : 100);

export function loadState(load: number): string {
    return load > 100 ? 'Overloaded' : load >= 70 ? 'Busy' : 'Calm';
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
                height: Math.max(6, (value / series.max) * 100),
                high: load && value > threshold(series),
            },
        ];
    });
}

export const barStyle = (height: number) =>
    height === 0 ? { visibility: 'hidden' as const } : { height: `${String(height)}%` };
