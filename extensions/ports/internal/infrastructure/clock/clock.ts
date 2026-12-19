import type { Bound } from '../../application/runner.ts';

// value: how long a program the ports run on a machine may take to answer, a share served on a new certificate
// included, in milliseconds.
export const answering = 30_000;

// value: a bound said as Go's `time.Duration` says it: `50ms`, `30s`.
export function spoken(milliseconds: number): string {
    return milliseconds < 1000 || milliseconds % 1000 !== 0
        ? `${String(milliseconds)}ms`
        : `${String(milliseconds / 1000)}s`;
}

// invariant: a bound is the host's clock, a signal ending once the milliseconds have passed from each run's start.
export function clock(milliseconds: number): Bound {
    return { after: () => AbortSignal.timeout(milliseconds), spoken: spoken(milliseconds) };
}
