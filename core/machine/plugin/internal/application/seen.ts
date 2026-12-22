import { createHash } from 'node:crypto';

import type { Done } from '../../contract/documents.ts';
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
// each as an answer says it, written as JSON, so two plans that differ in any word, a version among them, in a step
// as root or in a file written never share it. A plan that fetched a script adds the sum of its bytes, so other bytes at
// the same address are another plan.
export function digestOf(
    machine: string,
    steps: readonly Done[],
    scripts: readonly Script[] = [],
): string {
    const sums = scripts.map((one) => one.sum);
    return createHash('sha256')
        .update(JSON.stringify([machine, steps, ...(sums.length === 0 ? [] : [sums])]))
        .digest('hex')
        .slice(0, 16);
}

// invariant: an install handed the digest of a plan runs that plan or nothing: a digest that no longer names the plan
// it reads now is refused before root is asked and before any step runs (plan amendments 108 (c), 139 (Q2), 150 (a)).
// One handed none carries the plan it reads, as the command line's install does.
export function seenOf(
    seen: null | string,
    machine: string,
    acts: readonly Pick<Act, 'fetched' | 'plugin' | 'step'>[],
): void {
    if (seen !== null && seen !== digestOf(machine, acts.map(doneOf), scriptsOf(acts))) {
        throw planChanged.of(seen);
    }
}
