import { witnessOf } from '../../../../engine/host/told.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { refreshes } from '../domain/steps.ts';
import type { Act } from './planning.ts';

// invariant: a plan whose steps ask apt for a name refreshes apt's lists as its first step, shown and confirmed with
// the plan and run under its one authorization, as root when the first of those steps runs as root. The plan was read
// from apt's archive as the user (`archive.ts`); the re-ask of each version it shows (108 (c)) reads the machine's
// lists after that refresh, and a version that moved refuses the rest (139 (Q2), 156; a DIVERGENT row).
export function refreshed(acts: readonly Act[]): readonly Act[] {
    const first = acts.find((act) => act.exact?.way === 'apt');
    if (first === undefined) {
        return acts;
    }
    const step = refreshes(first.step.root());
    return [{ fetched: false, plugin: first.plugin, refreshes: true, step }, ...acts];
}

// value: the acts of a plan that refresh a manager's lists, and the others, in their order.
export function lists(acts: readonly Act[]): readonly [readonly Act[], readonly Act[]] {
    return [
        acts.filter((act) => act.refreshes === true),
        acts.filter((act) => act.refreshes !== true),
    ];
}

// invariant: whoever carries the plan is told of each step before it runs, since one stopped in the middle may already
// have replaced a copy; a refresh of a manager's lists replaces none, and is not told.
export function beginning(context: Context, act: Act): void {
    if (act.refreshes !== true) {
        witnessOf(context)?.begins();
    }
}
