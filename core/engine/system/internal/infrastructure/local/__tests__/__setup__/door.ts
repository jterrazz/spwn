import { mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { opened } from '../../door.ts';
import type { Door } from '../../door.ts';

// value: the door loaded from a state folder of the test's own, made under the system's temporary folder as the
// engine's would be: a folder of this user's alone, which the test removes when it ends.
export function loadedDoor(): { readonly door: Door; readonly state: string } {
    const made = mkdtempSync(join(tmpdir(), 'door-state-'));
    const state = realpathSync(made);
    const told = opened(state);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return { door: told.door, state };
}
