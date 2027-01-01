import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

import { short } from './ground.ts';
import { gitIn, lay } from './laid.ts';
import { shipped } from './shipped.ts';

export const base = `kind: pack
summary: 'The tools of every machine.'

plugins:
    # kept: the history of every file
    - '@spwn/git'
`;

export const parent = `kind: machinefile
summary: 'What the machines share.'

packs: ['@fleet/tools']
plugins:
    - '@spwn/node'
`;

export const child = `kind: machinefile
summary: 'One of them.'

extends: '@fleet/shared' # the parent
image: '@spwn/macos'
size: { cpus: 2, memory: 4G } # small on purpose

spwn: { scopes: ['machines:use'] } # what it may ask
protected: true
`;

type Fleet = Awaited<ReturnType<typeof shipped>>;

export async function told(
    { core }: Fleet,
    call: string,
    input: Readonly<Record<string, unknown>>,
    context: Context = given(background()),
): Promise<unknown> {
    const asked = core.calls.find((one) => one.meta().name === call);
    try {
        return await asked?.invoke(context, JSON.stringify(input));
    } catch (error) {
        return error instanceof FailureError ? error.mode.code : String(error);
    }
}

// value: the program as it ships over a home of the proof's own, with a folder of three files, in git, opened as a
// source: the one pack, the Machinefile that lists it, and the one that extends that.
export async function openedFleet() {
    const home = short();
    const root = join(realpathSync(home), 'fleet');
    mkdirSync(join(home, '.local/share/spwn-next'), { mode: 0o700, recursive: true });
    lay(join(root, 'packs/tools.yaml'), base);
    lay(join(root, 'machinefiles/shared.yaml'), parent);
    lay(join(root, 'machinefiles/keep.yaml'), child);
    gitIn(root, 'init', '-q');
    gitIn(root, 'add', '.');
    gitIn(root, 'commit', '-q', '-m', 'first');
    const fleet = await shipped(home);
    const open = await told(fleet, 'sources.open', { path: root, name: 'fleet' });
    return { fleet, open, root };
}

export const textAt = (root: string, file: string): string =>
    readFileSync(join(root, file), 'utf8');
