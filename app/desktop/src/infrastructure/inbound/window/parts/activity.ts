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
