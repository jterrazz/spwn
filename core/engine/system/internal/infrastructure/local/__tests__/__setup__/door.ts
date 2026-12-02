import { closeSync, openSync, rmSync, writeSync } from 'node:fs';
import { join } from 'node:path';

import type { Kernel, Door as Promised } from '../../../../../contract/kernel.ts';
import { carried, loaded } from '../../door.ts';
import type { Door } from '../../door.ts';
import { opened } from '../../placed.ts';
import { temporaryFolder } from './temporary.ts';

// value: the door as the addon answers it, loaded from a file of the test's own written in a state folder made as the
// engine's would be, under the system's temporary folder or the box's: a folder of this user's alone, which the test
// removes when it ends.
export function loadedDoor(folder: (name: string) => string = temporaryFolder): {
    readonly door: Door;
    readonly state: string;
} {
    const state = folder('door-state');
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
    folder: (name: string) => string = temporaryFolder,
): Promise<{ readonly door: Promised; readonly state: string }> {
    const state = folder('door-state');
    const told = await opened(kernel, state);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return { door: told.door, state };
}
