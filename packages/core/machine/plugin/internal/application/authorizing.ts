import type { Command } from '../../../../engine/system/contract/local.ts';
import type { Admin, Authorized } from '../../../../engine/system/contract/root.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { rootRefused } from '../../contract/modes.ts';
import type { Handed } from './access.ts';
import type { Act } from './plan.ts';

export function command(step: Step): Command {
    const [program = '', ...args] = step.run();
    const input = step.input();
    return { args, ...(input === undefined ? {} : { input }), program };
}

// value: the one right to run every admin step of a plan, none when it has none.
export async function authorized(
    context: Context,
    handed: Pick<Handed, 'root'>,
    machine: Machine,
    acts: readonly Act[],
): Promise<Authorized | undefined> {
    const admin: Admin[] = acts
        .filter((act) => act.step.root())
        .map((act) => ({ command: command(act.step), does: `${act.plugin}: ${act.step.does()}` }));
    if (admin.length === 0) {
        return undefined;
    }
    if (handed.root === undefined) {
        throw rootRefused.of(machine.name());
    }
    try {
        const port = await handed.root(context, machine);
        return await port.authorize(context, admin);
    } catch (error) {
        throw rootRefused.because(machine.name(), error);
    }
}
