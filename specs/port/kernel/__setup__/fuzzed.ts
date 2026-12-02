import type { KernelSystem } from '@spwn/specs/systems/kernel';

import { drawerOf, gateSeeds, longest } from './draw.ts';
import { caseRoot, machineOf, processOf } from './emulated.ts';
import { loaded } from './ground.ts';
import type { Played } from './mutants.ts';
import { replayed } from './replay.ts';
import type { Plan } from './replay.ts';
import type { Told } from './said.ts';

// value: the gate's seeds, in order.
export function gate(): readonly number[] {
    return Array.from({ length: gateSeeds.count }, (_each, at) => gateSeeds.first + at);
}

// value: the plan a seed draws in the gate.
export function drawn(seed: number): Plan {
    return { drawer: drawerOf(seed), length: longest };
}

// value: a plan run on the emulated kernel of a system, in a fresh machine at the case's folder, as the account the
// cases run as, with the branches of the emulated kernel the run went through, the door's loading left out; a mutant,
// when one is given, plays the kernel wrong in its one way.
export async function fuzzedOn(
    system: KernelSystem,
    plan: Plan,
    mutant: (played: Played) => Played = (played) => played,
): Promise<Told & { readonly branches: readonly string[] }> {
    const machine = machineOf(system);
    const root = caseRoot(system);
    const owner = { gid: 20, uid: 501, umask: 0o022 };
    machine.lay(root, {}, owner);
    machine.lay(`${root}-door`, {}, owner);
    const kernel = processOf(machine);
    const door = await loaded(kernel, `${root}-door`);
    const before = kernel.branches.taken.length;
    const told = await replayed(mutant({ door, kernel }), root, plan);
    return { ...told, branches: kernel.branches.taken.slice(before) };
}
