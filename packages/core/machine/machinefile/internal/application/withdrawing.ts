import { stands } from '../../../../extension/filed.ts';
import type { Key, Prepared } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { keyRefused } from '../../contract/modes.ts';
import { rights } from './rights.ts';

type Plan = { readonly name: string; readonly plan: Prepared };

async function carriedOut(context: Context, machine: Machine, one: Plan): Promise<void> {
    const { carry, steps } = one.plan;
    if (carry === undefined || steps.length === 0) {
        return;
    }
    const k = { held: false, key: one.name, removes: [], steps, wanted: '' };
    const [, error] = await carry(context, rights(undefined, k, machine));
    if (error !== undefined) {
        throw keyRefused.because(one.name, error);
    }
}

// invariant: each key whose absence means none is planned as a file without it would be, and carried out: all are
// planned before one runs, and one that may not be withdrawn by whoever asks refuses the whole, so nothing changed.
export async function withdrawn(
    context: Context,
    machine: Machine,
    keys: readonly Key[],
): Promise<void> {
    const plans: Plan[] = [];
    for (const { name, prepare } of keys.filter(stands)) {
        if (prepare !== undefined) {
            plans.push({ name, plan: await prepare(context, machine, '', []) });
        }
    }
    for (const { name, plan } of plans) {
        const [notice] = plan.notices ?? [];
        if (notice !== undefined) {
            throw keyRefused.of(`${name}: ${notice}`);
        }
    }
    for (const plan of plans) {
        await carriedOut(context, machine, plan);
    }
}
