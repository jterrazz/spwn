import type { Extension } from '../../extension/extension.ts';

// value: the seconds between two runs of a job, at the least.
const leastEvery = 60;

// invariant: the engine wakes for nothing sooner than a minute, so a job that asks for less is refused as it is linked,
// never run at another pace than the one it declares; and each says in one line why the Mac is woken for it.
export function pacedRefusal(e: Extension): string {
    for (const { every: seconds, name, why } of e.jobs ?? []) {
        if (!(seconds >= leastEvery && Number.isFinite(seconds))) {
            return `the job ${name} asks to run every ${String(seconds)} s, and the engine wakes for no job sooner than every ${String(leastEvery)} s`;
        }
        if (typeof why !== 'string' || why.trim() === '' || why.includes('\n')) {
            return `the job ${name} does not say in one line, under \`why\`, what the Mac is woken for`;
        }
    }
    return '';
}
