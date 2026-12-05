import { refreshes } from '../domain/steps.ts';
import type { Act } from './planning.ts';

// invariant: a plan whose steps ask apt for a name refreshes apt's lists as its first step, shown and confirmed with
// the plan and run under its one authorization, as root when the first of those steps runs as root; the plan itself
// was read from apt's archive as the user, into a folder of its own (`archive.ts`), so a call that only plans (a plan,
// a diff) never refreshes the machine's lists and never asks for root, and shows the version the refresh brings. The
// re-ask of each version the plan shows (amendment 108 (c)) is read from the machine's lists after that refresh, at
// the carry, and a version that moved since the plan refuses the rest (amendments 139 (Q2) and 156; a DIVERGENT row of
// specs/port/divergences.md: the oracle read the lists as the image left them). Every other plan is as it was.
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
