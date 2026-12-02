import { createMachine, defineSeed, macos, settled, ubuntu } from '@spwn/emulate';
import { packageData } from '@spwn/emulate/data';
import { guest, guestMarker } from '@spwn/emulate/shim';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { realKernel } from '../../kernel.ts';
import { ending } from './ending.ts';
import { ground } from './ground.ts';
import type { Ground } from './ground.ts';

export type { Ground };
export { settled };

// value: the kernels the system brick's policy is held to, each answering as a system does: the real one, on a marked
// throwaway guest alone, and the emulated one of each system, anywhere.
type Name = 'darwin' | 'linux' | 'real';

// value: the way a test is given the ground of a kernel: a call, since each test has a world of its own.
type Open = () => Promise<Ground>;

const account = { gid: 20, name: 'neo', uid: 501 };
const owner = { gid: account.gid, uid: account.uid, umask: 0o022 };

type World = { readonly end: () => void; readonly open: Open };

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
            const another = (): ReturnType<typeof machine.process> => machine.process(owner);
            return await ground(another(), base, false, another);
        },
    };
}

function anotherReal(): ReturnType<typeof realKernel> {
    return realKernel(ending);
}

// value: the user a name is handed to so that it is another's: a number no account of a throwaway guest holds.
const stranger = 4242;

// value: whether a name was handed to the stranger since the last world ended, which then gives its whole ground back.
const handed = { since: false };

function chown(path: string, user: number, flag: '-h' | '-R'): void {
    const told = Bun.spawnSync([
        'sudo',
        '-n',
        'chown',
        flag,
        `${String(user)}:${String(user)}`,
        path,
    ]);
    if (told.exitCode !== 0) {
        throw new Error(
            `${path} could not be handed to ${String(user)}: ${told.stderr.toString()}`,
        );
    }
}

// value: a name of the real kernel's ground made another's, itself and never what a link names, by sudo on the marked
// throwaway guest the real kernel runs on alone; the ground is given back whole when the world ends.
export function strangers(path: string): void {
    chown(path, stranger, '-h');
    handed.since = true;
}

function real(): World {
    const bases: string[] = [];
    return {
        end: () => {
            if (handed.since) {
                handed.since = false;
                for (const base of bases) {
                    chown(base, process.getuid?.() ?? 0, '-R');
                }
            }
            for (const base of bases) {
                Bun.spawnSync(['chmod', '-R', 'u+rwx', base]);
                rmSync(base, { force: true, recursive: true });
            }
        },
        open: async () => {
            const made = mkdtempSync(join(tmpdir(), 'spwn-k-'));
            const base = realpathSync(made);
            bases.push(base);
            return await ground(anotherReal(), base, true, anotherReal);
        },
    };
}

// value: the worlds a policy test is held to here: the emulated kernel of each system everywhere, the real one where
// the host says it is a marked throwaway guest, since a real kernel's folders are the host's.
const makers: readonly (readonly [Name, () => World])[] = [
    ['linux', () => emulated('linux')],
    ['darwin', () => emulated('darwin')],
    ...(guest(guestMarker) ? [['real', real] as const] : []),
];

// invariant: a test is run once for each kernel this host holds it to, titled with the kernel it runs on, and given
// the way to open the ground of that kernel; what a test opened is taken away when it ends, and an emulated one that
// refused a verb nobody read fails it. A test that starts a process is held to the real kernel alone, since the
// emulated kernel refuses a process verb until EMULATE-PROCESS. A test of what only the real kernel holds (another
// owner, a pipe, a hard link out of the ground, case folded and normalised names, the memory of the process) is
// held to the real kernel alone too: the emulator refuses a name of another owner until cases prove it.
export function kernels(
    held: { readonly processes?: boolean; readonly real?: boolean } = {},
): readonly (readonly [Name, Open])[] {
    const worlds: World[] = [];
    afterEach(() => {
        for (const world of worlds.splice(0)) {
            world.end();
        }
    });
    return makers
        .filter(([name]) => (held.processes !== true && held.real !== true) || name === 'real')
        .map(([name, make]) => [
            name,
            async () => {
                const world = make();
                worlds.push(world);
                return await world.open();
            },
        ]);
}
