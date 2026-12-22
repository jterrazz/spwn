import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Metric, Series, Span } from '../../../../application/fleet/model.ts';
import type { Follow, Read, Served } from '../../../../application/fleet/read.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { stamp } from '../../../../application/fleet/said.ts';

// invariant: every chart and figure of activity is followed here. The history is read again each minute, and a chart in
// invariant: place must not leave for the moment a refresh takes: a wait after an answer is told once it is slow enough
// invariant: to offer a retry. The figure itself still ages by the date of its sample.
export function historyOf(
    fleet: Fleet,
    {
        id,
        metric,
        span = '1h',
    }: { readonly id: string; readonly metric: Metric; readonly span?: Span },
): Follow<Served<Series>> {
    return (heard) => {
        let drawn = false;
        return fleet.usage(
            id,
            metric,
            span,
        )((read) => {
            if (drawn && read.kind === 'waiting' && read.retry === undefined) {
                return;
            }
            drawn = read.kind === 'read';
            heard(read);
        });
    };
}

// value: the wait between two reads of the history, a slow answer to one, and the longest interval taken at its word:
// value: a machine asleep between samples spaces them by hours, which must never pass for a rate of sampling.
const POLL = 60_000;
const SLOW = 4000;
const LONGEST = 600_000;

// invariant: a figure is current until its next sample is late: an interval, a poll, then its slowest quiet answer.
const lastsFor = (every = POLL) => Math.min(LONGEST, Math.max(POLL, every)) + POLL + SLOW;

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
    if (!read.kept && at !== undefined && now - at < lastsFor(series.every) && at <= now) {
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
