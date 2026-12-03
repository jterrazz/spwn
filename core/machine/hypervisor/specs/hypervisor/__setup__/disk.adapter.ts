import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Installs, Local } from '../../../../../engine/system/contract/local.ts';
import { realSystem } from '../../../../../engine/system/specs/__setup__/installed.ts';
import { Disk } from '../../__setup__/disk.ts';

let opening: Promise<Local> | undefined;
const made: string[] = [];

// value: a folder of the proof's own under the system's temporary folder, by its path after every link.
function scratchFolder(prefix: string): string {
    const folder = mkdtempSync(join(tmpdir(), prefix));
    return realpathSync(folder);
}

// invariant: the door to the files of a folder of the proof is the engine's own, opened once for the process over a
// folder of its own state, under the system's temporary folder, which goes with the process.
async function opened(): Promise<Local> {
    const scratch = scratchFolder('hypervisor-door-');
    made.push(scratch);
    const told = await realSystem().opened(join(scratch, 'state'), scratch);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return told.local;
}

process.once('exit', () => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: the door of installs of this computer, as the shipped engine reads a program before it runs it.
export function realInstalls(): Installs {
    return realSystem().installs;
}

// value: a fresh disk under the system's temporary folder, its root a folder nothing else holds, or the folder of that
// name inside one when a name is handed.
export async function disk(named?: string): Promise<Disk> {
    opening ??= opened();
    const local = await opening;
    const scratch = scratchFolder('hypervisor-root-');
    made.push(scratch);
    const root = named === undefined ? scratch : join(scratch, named);
    if (named !== undefined) {
        mkdirSync(root, { mode: 0o700 });
    }
    return new Disk(root, await local.files(root));
}
