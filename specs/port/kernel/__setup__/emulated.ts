import type { KernelCase, KernelSystem } from '@spwn/test/kernel';

import { homeOf, user } from '../../__setup__/account.ts';
import type { EmulatedKernel, Machine } from '../../kernel.specification.ts';
import { loaded } from './ground.ts';
import { runOn } from './run.ts';

// value: where a case's folder stands on each system: under the system's temporary folder as the real run's does.
export function caseRoot(system: KernelSystem): string {
    return system === 'darwin' ? '/private/tmp/spwn-c-case' : '/tmp/spwn-c-case';
}

// value: a process of the machine as the case's account, with the mask a process of the benches has.
export function processOf(
    machine: Machine,
    umask = 0o022,
    uid = user.uid,
    gid = user.gid,
): EmulatedKernel {
    return machine.process({ gid, uid, umask });
}

// value: a case run on the emulated kernel of a system, on the machine its chain handed: its tree laid in the machine's
// files at the case's folder, the emulated door loaded by the kernel's own verbs, then every call held to what the case
// says for that system.
export async function runEmulatedCase(
    machine: Machine,
    laid: KernelCase,
    system: KernelSystem,
    branches?: Set<string>,
): Promise<readonly string[]> {
    try {
        return await runOnMachine(machine, laid, system);
    } finally {
        for (const branch of machine.processBranches) {
            branches?.add(`${system}: ${branch}`);
        }
    }
}

async function runOnMachine(
    machine: Machine,
    laid: KernelCase,
    system: KernelSystem,
): Promise<readonly string[]> {
    const root = caseRoot(system);
    const beside = `${root}-door`;
    const owner = { gid: user.gid, uid: user.uid, umask: 0o022 };
    machine.lay(root, laid.tree, owner);
    machine.lay(beside, {}, owner);
    const kernel = processOf(machine);
    const door = await loaded(kernel, beside);
    const held = await kernel.boot.openFolder(root);
    const words = { $home: homeOf(system), $name: user.name, $root: root };
    const taken = (): readonly string[] => kernel.branches.taken;
    return await runOn(
        { door, held: 'value' in held ? held.value : -1, kernel, root, system, taken, words },
        laid,
    );
}

// value: every branch the emulated kernel of a machine answers through, by the system it is proven on, as `<system> <branch>`.
export function provenBranches(machine: Machine): readonly string[] {
    const { branches } = processOf(machine);
    return Object.entries(branches.proven).flatMap(([branch, kernels]) =>
        kernels.map((system) => `${system} ${branch}`),
    );
}
