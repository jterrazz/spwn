import type { CSSProperties } from 'react';

import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Metric, Need, Series, Span } from '../../../../application/fleet/model.ts';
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
    const heard = sample?.value === undefined ? sample?.read : at;
    return {
        ...chart,
        sample: { at, value: undefined, ...(heard === undefined ? {} : { read: heard }) },
    };
}

export function through(series: Series, now: number) {
    const at = series.sample?.at;
    return at === undefined ? 'Undated' : stamp(at, now);
}

// value: what stands under a figure that is missing: when it was last read, never a bare hour that reads as one.
export function lastReadOf(series: Series | undefined, now: number): string | undefined {
    const read = series?.sample?.read;
    return read === undefined ? undefined : `Last read ${stamp(read, now)}`;
}

export const latest = (series: Series | undefined) => series?.sample?.value;

export type Strain = 'Busy' | 'Calm' | 'No verdict yet' | 'Overloaded';

// invariant: "Overloaded" is the engine's word: its verdict when the answer carries it, otherwise the need it raised
// invariant: for this machine or three samples in a row above capacity. One peak is never an overload, and a verdict
// invariant: nobody can give is never said as calm.
export function strainOf(series: Series | undefined, needed = false): Strain | undefined {
    const sample = series?.sample;
    if (sample?.value === undefined) {
        return undefined;
    }
    if (sample.overloaded ?? (needed || sample.high === true)) {
        return 'Overloaded';
    }
    if (sample.unjudged === true) {
        return 'No verdict yet';
    }
    return sample.value >= 70 ? 'Busy' : 'Calm';
}

export const overloadNeeded = (needs: readonly Need[], id: string): boolean =>
    needs.some((need) => need.machine === id && need.overloaded === true);

// value: when the present overload began, in the words that follow it; none when its beginning was not seen.
export function sinceOf(series: Series | undefined, now: number): string | undefined {
    const since = series?.sample?.since;
    return since === undefined ? undefined : `Since ${stamp(since, now)}`;
}

// value: the load a machine can carry at once, in percent of its processors: the line every load chart draws.
const CAPACITY = 100;

export type Tint = 'hi' | 'peak' | undefined;

// value: how far up a bar the capacity line crosses it, in percent of the bar.
export const crossed = (value: number): number => (CAPACITY / value) * 100;

// invariant: only what stands above the line is tinted, and a bar whole when it belongs to an overload that lasted.
export function tintOf(value: number, lasting: boolean): Tint {
    return lasting ? 'hi' : value > CAPACITY ? 'peak' : undefined;
}

export type Bar = { readonly height: number; readonly line?: number; readonly tint?: Tint };

// invariant: each compact bar covers two samples. Leave a space if either sample was missing.
export function sparkOf(series: Series, load: boolean): readonly Bar[] {
    const gaps = new Set(series.gaps);
    const lasting = new Set(load ? series.high : []);
    return series.bars.flatMap((first, at) => {
        if (at % 2 !== 0) {
            return [];
        }
        if (gaps.has(at) || gaps.has(at + 1)) {
            return [{ height: 0 }];
        }
        const value = Math.min(series.max, Math.max(first, series.bars[at + 1] ?? first));
        const height = Math.max(6, (value / series.max) * 100);
        const lasted = lasting.has(at) || lasting.has(at + 1);
        const tint = tintOf(load && series.cores !== undefined ? value : 0, lasted);
        return [
            {
                height,
                ...(tint === undefined ? {} : { tint }),
                ...(tint === 'peak' ? { line: crossed(value) } : {}),
            },
        ];
    });
}

export const barStyle = ({ height, line }: Bar): CSSProperties =>
    height === 0
        ? { visibility: 'hidden' }
        : {
              height: `${String(height)}%`,
              ...(line === undefined ? {} : { '--line': `${line.toFixed(2)}%` }),
          };
