import { closeSync, mkdtempSync, openSync, realpathSync, rmSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Kernel, Door as Promised } from '../../../../../contract/kernel.ts';
import { carried, loaded } from '../../door.ts';
import type { Door } from '../../door.ts';
import { opened } from '../../placed.ts';

function grounded(): string {
    const made = mkdtempSync(join(tmpdir(), 'door-state-'));
    return realpathSync(made);
}

// value: the door as the addon answers it, loaded from a file of the test's own written in a state folder made under
// the system's temporary folder as the engine's would be: a folder of this user's alone, which the test removes when
// it ends.
export function loadedDoor(): { readonly door: Door; readonly state: string } {
    const state = grounded();
    const path = join(state, 'door-loaded');
    const fd = openSync(path, 'wx', 0o600);
    writeSync(fd, carried().bytes);
    const told = loaded(fd, path);
    closeSync(fd);
    rmSync(path);
    if (!('door' in told)) {
        throw new Error(`the door did not load: ${JSON.stringify(told)}`);
    }
    return { door: told.door, state };
}

// value: the door as a kernel hands it, loaded the way the engine loads it, from a state folder of the test's own.
export async function kernelDoor(
    kernel: Kernel,
): Promise<{ readonly door: Promised; readonly state: string }> {
    const state = grounded();
    const told = await opened(kernel, state);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return { door: told.door, state };
}
