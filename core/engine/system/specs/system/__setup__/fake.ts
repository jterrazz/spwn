import { createMachine, defineSeed, macos, ubuntu } from '@spwn/emulate';
import { packageData } from '@spwn/emulate/data';

import { createSystem } from '../../../composition.ts';
import type { Computer } from './contract.ts';
import { script } from './installed.ts';
import type { Program } from './installed.ts';

// value: the systems the fake stands for, each an emulated kernel of its own.
export const fakeSystems = ['linux', 'darwin'] as const;

const account = { gid: 20, name: 'neo', uid: 501 };
const owner = { gid: account.gid, uid: account.uid, umask: 0o022 };

// value: where the fake lays the suite's programs, as the Go's fake held them.
const place = '/fake';

type Laid =
    | { readonly file: string; readonly mode: number }
    | { readonly folder: Record<string, Laid> };

// value: the programs installed as a tree of folders, each program a script at mode 0755, by the folder and the name
// it is found at.
function treeOf(installed: Readonly<Record<string, Program>>): Record<string, Laid> {
    const tree: Record<string, { folder: Record<string, Laid> }> = {};
    for (const [at, program] of Object.entries(installed)) {
        const [folder = '', name = ''] = at.split('/');
        tree[folder] ??= { folder: {} };
        tree[folder].folder[name] = { file: script(program), mode: 0o755 };
    }
    return tree;
}

// value: a computer of the system named, emulated: one user's machine, the programs laid under `/fake`, and the
// system brick's runner over a process of that user.
export function fake(
    system: (typeof fakeSystems)[number],
    installed: Readonly<Record<string, Program>>,
): Computer {
    const home = system === 'darwin' ? '/Users/neo' : '/home/neo';
    const seed = defineSeed({
        slices: {
            accounts: {
                home,
                uid: account.uid,
                users: [{ home, name: account.name, shell: '/bin/sh', uid: account.uid }],
            },
        },
    });
    const machine = createMachine(system === 'darwin' ? macos : ubuntu, {
        data: packageData(),
        seeds: [seed],
    });
    machine.lay(place, treeOf(installed), owner);
    return { place, runner: createSystem(machine.process(owner)).programs };
}
