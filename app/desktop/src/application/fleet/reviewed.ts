import { actOf } from './acts.ts';
import type { Act } from './acts.ts';
import type { Fleet } from './gateway.ts';
import type { Call, MachineMachinefile } from './model.ts';
import type { Attempt } from './read.ts';
import { UNSERVED } from './read.ts';
import { list } from './viewed.ts';
import type { View } from './viewed.ts';

export async function reviewed(
    call: Call,
    view: View,
    fleet: Fleet,
    attempt?: Attempt,
): Promise<Act | undefined> {
    const { preview } = fleet;
    if (
        call.name !== 'machinefile.apply' ||
        preview === undefined ||
        Object.keys(call.inputs).length !== 1 ||
        call.inputs.machines === undefined
    ) {
        return actOf(call, view, fleet.built);
    }
    const machines: string[] = [];
    const machinefiles: Record<string, MachineMachinefile> = {};
    for (const machine of list(call, 'machines')) {
        const plan = await preview(machine, undefined, false, attempt);
        if (attempt?.signal.aborted === true) {
            return undefined;
        }
        if (plan.steps.length === 0) {
            continue;
        }
        machines.push(machine);
        machinefiles[machine] = {
            machine,
            plan,
            checks: UNSERVED,
            drift: UNSERVED,
            extras: UNSERVED,
            file: UNSERVED,
            matches: UNSERVED,
            source: UNSERVED,
        };
    }
    if (machines.length === 0) {
        return undefined;
    }
    return actOf({ name: call.name, inputs: { machines } }, { ...view, machinefiles }, fleet.built);
}
