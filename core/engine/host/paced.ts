import type { Extension } from '../../extension/extension.ts';

// value: the seconds between two runs of a job, at the least.
const leastEvery = 60;

// value: the seconds an act of a job may take at the most: the longest wait a timer of the engine holds, 24 days.
const mostBound = 2_147_483;

// invariant: the engine wakes for nothing sooner than a minute, so a job that asks for less is refused as it is linked,
// never run at another pace than the one it declares; and each says in one line why the Mac is woken for it.
export function pacedRefusal(e: Extension): string {
    for (const { acts, every: seconds, name, why } of e.jobs ?? []) {
        if (!(seconds >= leastEvery && Number.isFinite(seconds))) {
            return `the job ${name} asks to run every ${String(seconds)} s, and the engine wakes for no job sooner than every ${String(leastEvery)} s`;
        }
        if (typeof why !== 'string' || why.trim() === '' || why.includes('\n')) {
            return `the job ${name} does not say in one line, under \`why\`, what the Mac is woken for`;
        }
        if (acts !== undefined && !(acts.bound > 0 && acts.bound <= mostBound)) {
            return `the job ${name} acts for at most ${String(acts.bound)} s, and the engine holds an act to a bound above 0 and up to ${String(mostBound)} s`;
        }
    }
    return '';
}
