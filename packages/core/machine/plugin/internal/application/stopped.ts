import { progressOf } from '../../../../kernel/call/progress.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Done } from '../../contract/documents.ts';
import type { Act } from './planning.ts';

// value: the steps done so far, and whether they are those of an update.
type Told = { readonly steps: readonly Done[]; readonly update: boolean };

// value: an update tells each plugin it begins as a step of its operation, once.
export function begins(context: Context, act: Act, { steps, update }: Told): void {
    if (update && steps.at(-1)?.plugin !== act.plugin) {
        progressOf(context).step(`update ${act.plugin}`);
    }
}

// invariant: a plan stops at the first step that fails, since a later one can need it and each was approved on what the
// ones before it leave. The failure names the plugins after it that no step was run for, and of an update those that
// were moved before it.
export function stoppedAt(
    error: Error,
    acts: readonly Act[],
    { at, steps, update }: Told & { readonly at: number },
): Error {
    const begun = new Set(acts.slice(0, at + 1).map((act) => act.plugin));
    const later = new Set(acts.slice(at + 1).map((act) => act.plugin));
    const untried = [...later].filter((plugin) => !begun.has(plugin));
    const moved = new Set(update ? steps.map((step) => step.plugin) : []);
    const whole = [...moved].filter((plugin) => plugin !== acts[at]?.plugin);
    const more = [
        ...(whole.length === 0 ? [] : [`updated before it: ${whole.join(', ')}`]),
        ...(untried.length === 0 ? [] : [`not tried: ${untried.join(', ')}`]),
    ];
    const failure = held(error);
    return failure === undefined || more.length === 0 ? error : failure.adding(more.join('; '));
}
