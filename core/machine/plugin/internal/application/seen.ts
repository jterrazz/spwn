import { createHash } from 'node:crypto';

import { unread } from '../../../../kernel/failure/unread.ts';
import { planChanged } from '../../contract/modes.ts';
import type { Act } from './planning.ts';
import { doneOf } from './running.ts';

// value: a script a plan fetched: its plugin, and the sum of the bytes its step runs.
export type Script = { readonly plugin: string; readonly sum: string };

export function scriptsOf(
    acts: readonly Pick<Act, 'fetched' | 'plugin' | 'step'>[],
): readonly Script[] {
    return acts
        .filter((act) => act.fetched)
        .map(({ plugin, step }) => ({
            plugin,
            sum: createHash('sha256')
                .update(step.run().at(-1) ?? '')
                .digest('hex'),
        }));
}

// invariant: the digest names one plan: the first 8 bytes of the SHA-256 of the machine and every step in its order,
// each as an answer says it and with the command it runs as a list of words, written as JSON, as the digest of a
// Machinefile's plan does. So two plans that differ in any word a person reads, in a byte of a script, or in a copy a
// step carries the identity of, never share it. The input of a step is bound by its mark (`Value.mark`), so a plan whose
// hidden address changed is another and its digest helps nobody guess that address; an engine started again reads such
// a plan again.
export function digestOf(machine: string, acts: readonly Pick<Act, 'plugin' | 'step'>[]): string {
    const steps = acts.map((act) => [
        doneOf(act),
        act.step.run(),
        ...(act.step.input() === undefined ? [] : [act.step.input()?.mark()]),
    ]);
    return createHash('sha256')
        .update(JSON.stringify([machine, steps]))
        .digest('hex')
        .slice(0, 16);
}

// invariant: an install handed the digest of a plan runs that plan or nothing: a digest that no longer names the plan
// it reads now is refused before root is asked and before any step runs (plan amendments 108 (c), 139 (Q2), 150 (a)).
// One handed none carries the plan it reads, as the command line's install does.
export function seenOf(
    seen: null | string,
    machine: string,
    acts: readonly Pick<Act, 'plugin' | 'step'>[],
): void {
    if (seen !== null && seen !== digestOf(machine, acts)) {
        throw unread(
            planChanged,
            acts.map(({ step }) => step.input()),
        ).of(seen);
    }
}
