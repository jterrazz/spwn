import type { Extension } from '../../../../extension/extension.ts';
import { thisMac } from '../../../../extension/machine.ts';

// value: the kind of a machine: This Mac, the Mac the engine runs on, or a guest, any other machine of the fleet.
export function kindOf(machine: string): 'guest' | 'this-mac' {
    return machine === thisMac ? 'this-mac' : 'guest';
}

// invariant: an extension applies to a machine when it names no kind it runs on, or names the kind the machine is of.
export function appliesTo(part: Extension, machine: string): boolean {
    return part.runsOn === undefined || part.runsOn.includes(kindOf(machine));
}
