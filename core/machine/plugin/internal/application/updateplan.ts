import type { Machine } from '../../../../extension/machine.ts';
import type { Plan } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { updatingOf } from './choosing.ts';
import { foretold } from './foretelling.ts';
import type { Handed } from './reading.ts';
import { refreshed } from './refreshed.ts';
import { saidLeft } from './saying.ts';
import { updateOf } from './seen.ts';

// value: an update as it was planned, said before it runs: its steps, what it leaves and why, and its mark.
export async function updatePlan(
    context: Context,
    { handed, machine }: { readonly handed: Handed; readonly machine: Machine },
    { acts: moving, here, left, told }: Awaited<ReturnType<typeof updatingOf>>,
): Promise<Plan> {
    const acts = refreshed(moving);
    const says = [...(await told()), ...(await saidLeft(context, machine, left))];
    const plan = await foretold(context, handed, machine, { acts, notices: says });
    return { ...plan, seen: updateOf(machine, { acts, here, says }) };
}
