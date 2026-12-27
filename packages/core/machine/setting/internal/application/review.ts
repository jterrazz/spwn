import { createHash } from 'node:crypto';

import type { Machine } from '../../../../extension/machine.ts';
import { needed } from '../../../../kernel/confirmation/confirmation.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Changes } from '../../contract/levels.ts';
import type { Shared } from '../domain/level.ts';

type Change = Changes[number];
// value: what becomes of a machine by a choice made above it: left as its own choice has it, settled already, its
// interrupted note to repair or not, left `stopped` while it is off, waiting for its
// refresh since an earlier change of the same choice failed on it, or changed through its handle.
export type Way =
    | { readonly handle: Machine; readonly kind: 'changes' }
    | { readonly kind: 'left' | 'stopped' | 'waits' }
    | { readonly kind: 'settled'; readonly repairs: boolean };

export type Step = {
    readonly machine: string;
    readonly snapshot: readonly unknown[];
    readonly changed: boolean | undefined;
    readonly apply: () => Promise<Change>;
    readonly value: string | undefined;
    readonly way: () => Promise<Way>;
};

// invariant: a question leaves no mutable approval behind. The caller echoes the digest of its own snapshot.
export function review(summary: string, snapshot: readonly unknown[]) {
    const digest = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex').slice(0, 16);
    const question = `${summary} Confirm with --seen ${digest} --yes.`;
    return {
        question,
        check: (seen: null | string) => {
            if (seen !== digest) {
                throw needed.of(question);
            }
        },
    };
}

export function shared(key: string, upper: Shared, steps: readonly Step[]) {
    const affected = steps.filter((step) => step.changed === true).map((step) => step.machine);
    const possible = steps.filter((step) => step.changed === undefined).map((step) => step.machine);
    const known = affected.length === 0 ? '' : `: ${affected.join(', ')}`;
    const unknown = possible.length === 0 ? '' : ` Also possibly affected: ${possible.join(', ')}.`;
    return review(
        `${affected.length.toString()} machines affected${known}.${unknown} Remove ${key}. Each machine below falls back to the level above, or loses the value.`,
        ['shared', key, upper, steps.map((step) => [step.machine, step.changed, step.snapshot])],
    );
}

export async function perform(steps: readonly Step[]): Promise<Changes> {
    const results: Change[] = [];
    for (const { machine, apply } of steps) {
        try {
            results.push(await apply());
        } catch (error) {
            results.push({
                machine,
                status: 'failed',
                ...(held(error) === undefined ? {} : { code: held(error)?.mode.code ?? '' }),
            });
        }
    }
    return results;
}
