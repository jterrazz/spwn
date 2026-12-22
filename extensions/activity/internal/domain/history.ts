import { sum } from './words.ts';

// value: how many samples in a row a machine must be over the limit to be said overloaded.
export const streak = 3;

// invariant: a rate is what a count moved between two readings in a row, per second, in megabytes of a million bytes
// to a tenth. With no time between the two, or a count that went back, as after a restart, there is no rate, never a
// zero nor a negative one.
export function rate(before: number, after: number, seconds: number): number | undefined {
    if (seconds < 1 || after < before) {
        return undefined;
    }
    return Math.round((after - before) / seconds / 1e5) / 10;
}

// invariant: a sample is due when the last is at least as old as the time between two; the first is always due.
export function due(last: number, now: number, every: number): boolean {
    return now - last >= every;
}

// invariant: a sample is within a span when it is younger than it, counted back from the newest sample kept.
export function within(at: number, newest: number, span: number): boolean {
    return newest - at < span;
}

export type Summary = { readonly mean: number; readonly peak: number };

// invariant: over the samples read, the oldest first: the highest, and the mean in whole percent. With none, there is
// neither, never a zero.
export function summary(percents: readonly number[]): Summary | undefined {
    if (percents.length === 0) {
        return undefined;
    }
    return {
        mean: Math.round(sum(percents) / percents.length),
        peak: Math.max(0, ...percents),
    };
}

// invariant: a machine is overloaded when each of its last samples, as many as the streak, is over the limit; with
// fewer samples than the streak, or one of them not read, nothing says whether it is.
export function overloaded(
    percents: readonly (number | undefined)[],
    limit: number,
): boolean | undefined {
    const last = percents.slice(-streak).filter((percent) => percent !== undefined);
    return last.length < streak ? undefined : last.every((percent) => percent > limit);
}
