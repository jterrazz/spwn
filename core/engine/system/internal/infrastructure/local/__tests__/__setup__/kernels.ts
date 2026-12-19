import type { Kernel } from '../../../../../contract/kernel.ts';
import { account } from './accounts.ts';
import { ground } from './ground.ts';
import type { Ground } from './ground.ts';
import { real } from './world.ts';
import type { World } from './world.ts';

export type { Ground } from './ground.ts';

// value: what a policy test asks of an emulated machine of a specification: a folder laid, and a process of a user.
interface Emulated {
    readonly lay: (
        path: string,
        tree: Readonly<Record<string, never>>,
        owner: { readonly gid: number; readonly uid: number; readonly umask: number },
    ) => void;
    readonly process: (options: {
        readonly gid: number;
        readonly pid: number;
        readonly uid: number;
        readonly umask: number;
    }) => Kernel;
}

// value: the machines a specification of the system brick's policy composes, one for each system, which a chain hands.
export type Machines = { readonly darwin: Emulated; readonly linux: Emulated };

// value: the kernels the system brick's policy is held to, each answering as a system does: the real one, on a marked
// throwaway guest alone, and the emulated one of each system, anywhere.
export type Name = 'darwin' | 'linux' | 'real';

const owner = { gid: account.gid, uid: account.uid, umask: 0o022 };

// value: how many grounds a test opened on a machine, so that the second is a folder of its own, as a machine of its own
// would have given it.
const opened = new WeakMap<Emulated, number>();

// value: the last process number a test took on a machine, which no second process of the machine may take again.
const pids = new WeakMap<Emulated, number>();

async function emulated(machine: Emulated, name: 'darwin' | 'linux'): Promise<Ground> {
    const count = (opened.get(machine) ?? 0) + 1;
    opened.set(machine, count);
    const base = `${name === 'darwin' ? '/private/tmp/spwn-k' : '/tmp/spwn-k'}${count === 1 ? '' : String(count)}`;
    machine.lay(base, {}, owner);
    const another = (): Kernel => {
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
export function kernels(marked: boolean): readonly (readonly [Name])[] {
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
