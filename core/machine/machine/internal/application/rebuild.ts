import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Machine } from '../../contract/documents.ts';
import { hostFailed, noMachine, unavailable } from '../../contract/modes.ts';
import type { Machines } from './machines.ts';
import { hosting, shown } from './shown.ts';

export async function retain(context: Context, machines: Machines, name: string): Promise<Machine> {
    const machine = await machines.machine(context, name);
    if (machine.state === 'not-made') {
        throw noMachine.of(name);
    }
    if (machine.ephemeral !== true) {
        return shown(machine);
    }
    if (!machines.host.retain) {
        throw hostFailed.of(name);
    }
    await hosting(name, machines.host.retain(context, machine.id));
    return shown({ ...machine, ephemeral: false });
}

// invariant: no machine, store or hypervisor is handed to this refusal.
export async function closed(): Promise<never> {
    return await Promise.reject(unavailable.of(''));
}
