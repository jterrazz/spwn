import type { KernelCase, KernelSystem } from '@spwn/specs/systems/kernel';
import { packageData } from '@spwn/test/data';
import { createMachine, defineSeed, macos, ubuntu } from '@spwn/test/double';
import type { EmulatedKernel, Machine } from '@spwn/test/double';

import { loaded } from './ground.ts';
import { runOn } from './run.ts';

// value: the account an emulated case runs as, the same on both systems, and where its folders stand.
const user = { gid: 20, name: 'neo', uid: 501 };

function homeOf(system: KernelSystem): string {
    return system === 'darwin' ? '/Users/neo' : '/home/neo';
}

// value: where a case's folder stands on each system: under the system's temporary folder as the real run's does.
export function caseRoot(system: KernelSystem): string {
    return system === 'darwin' ? '/private/tmp/spwn-c-case' : '/tmp/spwn-c-case';
}

// value: a machine of the system a case is held to, its list of users holding the case's account.
export function machineOf(system: KernelSystem): Machine {
    const home = homeOf(system);
    const seed = defineSeed({
        slices: {
            accounts: {
                home,
                uid: user.uid,
                users: [{ home, name: user.name, shell: '/bin/sh', uid: user.uid }],
            },
        },
    });
    return createMachine(system === 'darwin' ? macos : ubuntu, {
        data: packageData(),
        seeds: [seed],
    });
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

// value: a case run on the emulated kernel of a system: its tree laid in the machine's files at the case's folder, the
// emulated door loaded by the kernel's own verbs, then every call held to what the case says for that system.
export async function runEmulatedCase(
    laid: KernelCase,
    system: KernelSystem,
    branches?: Set<string>,
): Promise<readonly string[]> {
    const machine = machineOf(system);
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
