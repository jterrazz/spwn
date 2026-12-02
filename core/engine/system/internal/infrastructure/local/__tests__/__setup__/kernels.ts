import { createMachine, defineSeed, macos, settled, ubuntu } from '@spwn/emulate';
import { packageData } from '@spwn/emulate/data';

import { ground } from './ground.ts';
import type { Ground } from './ground.ts';
import { marked, real } from './real.ts';
import type { Open, World } from './real.ts';

export type { Ground };
export { settled };

// value: the kernels the system brick's policy is held to, each answering as a system does: the real one, on a marked
// throwaway guest alone, and the emulated one of each system, anywhere.
type Name = 'darwin' | 'linux' | 'real';

const account = { gid: 20, name: 'neo', uid: 501 };
const owner = { gid: account.gid, uid: account.uid, umask: 0o022 };

function machineOf(name: 'darwin' | 'linux'): ReturnType<typeof createMachine> {
    const home = name === 'darwin' ? '/Users/neo' : '/home/neo';
    const seed = defineSeed({
        slices: {
            accounts: {
                home,
                uid: account.uid,
                users: [{ home, name: account.name, shell: '/bin/sh', uid: account.uid }],
            },
        },
    });
    return createMachine(name === 'darwin' ? macos : ubuntu, {
        data: packageData(),
        seeds: [seed],
    });
}

function emulated(name: 'darwin' | 'linux'): World {
    return {
        end: () => undefined,
        open: async () => {
            const machine = machineOf(name);
            const base = name === 'darwin' ? '/private/tmp/spwn-k' : '/tmp/spwn-k';
            machine.lay(base, {}, owner);
            let pid = 4242;
            const another = (): ReturnType<typeof machine.process> => {
                pid += 1;
                return machine.process({ ...owner, pid });
            };
            return await ground(another(), base, false, another);
        },
    };
}

// value: the worlds a policy test is held to here: the emulated kernel of each system everywhere, the real one where
// the host says it is a marked throwaway guest, since a real kernel's folders are the host's.
const makers: readonly (readonly [Name, () => World])[] = [
    ['linux', () => emulated('linux')],
    ['darwin', () => emulated('darwin')],
    ...(marked ? [['real', real] as const] : []),
];

// invariant: a test is run once for each kernel this host holds it to, titled with the kernel it runs on, and given
// the way to open the ground of that kernel; what a test opened is taken away when it ends, and an emulated one that
// refused a verb nobody read fails it.
export function kernels(): readonly (readonly [Name, Open])[] {
    const worlds: World[] = [];
    afterEach(() => {
        for (const world of worlds.splice(0)) {
            world.end();
        }
    });
    return makers.map(([name, make]) => [
        name,
        async () => {
            const world = make();
            worlds.push(world);
            return await world.open();
        },
    ]);
}
