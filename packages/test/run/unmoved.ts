import { spawnSync } from 'node:child_process';
import { constants } from 'node:os';
import { resolve } from 'node:path';

import { guardAt } from './guard.ts';

// invariant: `unmoved.ts <program> [argument]...` runs the program with no news of the networks of the computer, so
// that a container that starts beside a suite takes no page of its browser away, and ends as the program did. A Mac
// starts its containers in a system of their own: the program runs as it is there.
const argv = process.argv.slice(2);
const guard = guardAt(resolve(import.meta.dirname, '../../../.artifacts/unmoved/guard'));
const [program = '', ...given] = guard === undefined ? argv : [guard, '--unmoved', ...argv];
const { error, signal, status } = spawnSync(program, given, { stdio: 'inherit' });
if (error !== undefined) {
    throw error;
}
process.exitCode = signal === null ? (status ?? 1) : 128 + constants.signals[signal];
