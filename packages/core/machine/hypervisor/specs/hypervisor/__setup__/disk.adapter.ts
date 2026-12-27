import { lastingFolder } from '@spwn/test/run';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { Installs, Local } from '../../../../../engine/system/contract/local.ts';
import { realSystem } from '../../../../../engine/system/specs/__setup__/installed.ts';
import { Disk } from '../../__setup__/disk.ts';

let opening: Promise<Local> | undefined;

// invariant: the door to the files of a folder of the proof is the engine's own, opened once for the process over a
// folder of its own state, under the system's temporary folder, which goes with the process.
async function opened(): Promise<Local> {
    const scratch = lastingFolder('hypervisor-door');
    const told = await realSystem().opened(join(scratch, 'state'), scratch);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return told.local;
}

// value: the door of installs of this computer, as the shipped engine reads a program before it runs it.
export function realInstalls(): Installs {
    return realSystem().installs;
}

// value: a fresh disk under the system's temporary folder, its root a folder nothing else holds, or the folder of that
// name inside one when a name is handed.
export async function disk(named?: string): Promise<Disk> {
    opening ??= opened();
    const local = await opening;
    const scratch = lastingFolder('hypervisor-root');
    const root = named === undefined ? scratch : join(scratch, named);
    if (named !== undefined) {
        mkdirSync(root, { mode: 0o700 });
    }
    return new Disk(root, await local.files(root));
}
