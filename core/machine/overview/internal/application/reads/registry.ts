import { remoteLogin, screenLock, sshKey } from './access.ts';
import { diskUsed, timeMachine } from './disk.ts';
import type { Reading } from './reading.ts';
import { automaticUpdates, pendingUpdates } from './updates.ts';

// value: every read this build holds, by the name of its check: the Security and the Identity checks a plugin of the
// store declares with no `read` of its own.
export const readings: ReadonlyMap<string, Reading> = new Map([
    ['automatic-updates', automaticUpdates],
    ['disk-used', diskUsed],
    ['pending-updates', pendingUpdates],
    ['remote-login', remoteLogin],
    ['screen-lock', screenLock],
    ['ssh-key', sshKey],
    ['time-machine', timeMachine],
]);
