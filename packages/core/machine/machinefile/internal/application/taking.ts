import type { Machine } from '../../../../extension/machine.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import { kept } from '../../../../kernel/secret/screen.ts';
import { pasted } from '../../../../kernel/step/pasted.ts';
import type { ApplyInput } from '../../contract/inputs.ts';

// value: what an apply was asked for, as it was typed.
export type Typed = Pick<ApplyInput, 'machinefile' | 'only' | 'phase'>;

function flag(name: string, value: null | string): readonly string[] {
    return value === null || value === '' ? [] : [`--${name} ${pasted(value)}`];
}

// invariant: an apply that takes back asks for two proofs, the digest of the plan read and the name of its machine: one
// refusal says both, as the one command that gives them, so no second refusal asks for the other.
export function takingBack(machine: Pick<Machine, 'name'>, typed: Typed, digest: string): string {
    const command = [
        `${program} machinefile apply`,
        ...(typed.machinefile === null || typed.machinefile === ''
            ? []
            : [pasted(typed.machinefile)]),
        `--on ${pasted(machine.name())}`,
        ...flag('only', typed.only),
        ...flag('phase', typed.phase),
        `--remove --seen ${digest} --confirm ${pasted(machine.name())}`,
    ].join(' ');
    return kept(`read the plan, then run \`${command}\`: only that plan runs`);
}
