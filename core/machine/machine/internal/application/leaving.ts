import { recordTarget } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import type { Deleted } from '../../contract/documents.ts';
import type { NameInput } from '../../contract/inputs.ts';
import { remove } from '../../contract/machines.ts';
import { noMachine } from '../../contract/modes.ts';
import type { Machine } from '../domain/machine.ts';
import type { Machines } from './machines.ts';
import { hosting } from './shown.ts';

// value: what a delete says when no guest was left to delete.
const already = 'Its machine is already gone. Spwn forgot it.';

// value: the machine a delete names, and whether its guest is already gone, so only what Spwn kept of it is left.
export type Leaving = { readonly gone: boolean; readonly machine: Machine };

// invariant: a word is a machine of the fleet first. A machine that is gone is looked for only when there is none.
export async function leaving(machines: Machines, context: Context, raw: string): Promise<Leaving> {
    try {
        return { gone: false, machine: await machines.machine(context, raw) };
    } catch (error) {
        const { host } = machines;
        if (from(error).mode.code !== noMachine.code || host.gone === undefined) {
            throw error;
        }
        const machine = await hosting(raw, host.gone(context, raw));
        if (machine === undefined) {
            throw error;
        }
        return { gone: true, machine };
    }
}

// value: a machine deleted, or forgotten when its guest was already gone, which its note says.
export async function gone(
    machines: Machines,
    context: Context,
    input: NameInput,
): Promise<Deleted> {
    const left = await leaving(machines, context, input.name);
    const { id, name } = left.machine;
    recordTarget(context, remove.name, name);
    await hosting(name, machines.host.delete(context, id));
    await machines.reaching.spell(context).catch(() => undefined);
    return { id, name, ...(left.gone ? { note: already } : {}) };
}
