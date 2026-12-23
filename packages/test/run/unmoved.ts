import { spawn } from 'node:child_process';
import { constants } from 'node:os';
import { resolve } from 'node:path';

import { guardAt } from './guard.ts';

// invariant: `unmoved.ts <program> [argument]...` runs the program with no news of the networks of the computer, so
// that a container that starts beside a suite takes no page of its browser away, and ends as the program did. A Mac
// starts its containers in a system of their own: the program runs as it is there.
// invariant: asked to end, it asks the program and waits for it, so nothing is left running. A terminal hands its
// interruption to both at once, and the program has its own already.
const argv = process.argv.slice(2);
const guard = guardAt(resolve(import.meta.dirname, '../../../.artifacts/unmoved/guard'));
const [program = '', ...given] = guard === undefined ? argv : [guard, '--unmoved', ...argv];
const child = spawn(program, given, { stdio: 'inherit' });
for (const signal of ['SIGHUP', 'SIGTERM'] as const) {
    process.on(signal, () => {
        child.kill(signal);
    });
}
process.on('SIGINT', () => undefined);
child.on('exit', (code, signal) => {
    process.exitCode = signal === null ? (code ?? 1) : 128 + constants.signals[signal];
});
