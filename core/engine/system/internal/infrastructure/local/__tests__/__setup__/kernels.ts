import type { Machine } from '@spwn/test/double';

import { account } from './accounts.ts';
import { ground } from './ground.ts';
import type { Ground } from './ground.ts';
import { marked, real } from './real.ts';
import type { World } from './real.ts';

export { marked } from './real.ts';
export type { Ground } from './ground.ts';

// value: the machines a specification of the system brick's policy composes, one for each system, which a chain hands.
export type Machines = { readonly darwin: Machine; readonly linux: Machine };

// value: the kernels the system brick's policy is held to, each answering as a system does: the real one, on a marked
// throwaway guest alone, and the emulated one of each system, anywhere.
export type Name = 'darwin' | 'linux' | 'real';

const owner = { gid: account.gid, uid: account.uid, umask: 0o022 };

// value: how many grounds a test opened on a machine, so that the second is a folder of its own, as a machine of its own
// would have given it.
const opened = new WeakMap<Machine, number>();

// value: the last process number a test took on a machine, which no second process of the machine may take again.
const pids = new WeakMap<Machine, number>();

async function emulated(machine: Machine, name: 'darwin' | 'linux'): Promise<Ground> {
    const count = (opened.get(machine) ?? 0) + 1;
    opened.set(machine, count);
    const base = `${name === 'darwin' ? '/private/tmp/spwn-k' : '/tmp/spwn-k'}${count === 1 ? '' : String(count)}`;
    machine.lay(base, {}, owner);
    const another = (): ReturnType<typeof machine.process> => {
        const pid = (pids.get(machine) ?? 4242) + 1;
        pids.set(machine, pid);
        return machine.process({ ...owner, pid });
    };
    return await ground(another(), base, false, another);
}

const worlds: World[] = [];

// invariant: a test is run once for each kernel this host holds it to, titled with the kernel it runs on; what a test
// opened of the real kernel is taken away when it ends, and an emulated machine that refused a verb nobody read fails
// the chain that composed it.
export function kernels(): readonly (readonly [Name])[] {
    afterEach(() => {
        for (const world of worlds.splice(0)) {
            world.end();
        }
    });
    return [['linux'], ['darwin'], ...(marked ? [['real'] as const] : [])];
}

// value: the ground of the kernel a test is run on: a folder of the emulated machine the chain composed for its system,
// or a folder of the host's own for the real kernel.
export async function open(name: Name, machines: Machines): Promise<Ground> {
    if (name === 'real') {
        const world = real();
        worlds.push(world);
        return await world.open();
    }
    return await emulated(machines[name], name);
}
