import type { Subprocess } from 'bun';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// invariant: the command given runs with a temporary folder of its own, removed when the command ends and when it is
// stopped from outside: the command waits on real programs and could not hear the signal itself, so this process does,
// ends it with everything it started, and removes the folder. It listens before it makes the folder and starts the
// command: a signal that comes meanwhile is answered once this process waits, when the command can be ended.
const started: Subprocess[] = [];
let stopped = false;
const stop = (): void => {
    stopped = true;
    for (const run of started) {
        process.kill(-run.pid, 'SIGKILL');
    }
};
for (const signal of ['SIGHUP', 'SIGINT', 'SIGTERM'] as const) {
    process.on(signal, stop);
}
const folder = mkdtempSync(join(tmpdir(), 'attest-'));
const run = Bun.spawn(process.argv.slice(2), {
    detached: true,
    env: { ...process.env, TMPDIR: folder },
    stdio: ['ignore', 'inherit', 'inherit'],
});
started.push(run);
const ended = await run.exited;
rmSync(folder, { force: true, recursive: true });
process.exitCode = stopped ? 1 : ended;
