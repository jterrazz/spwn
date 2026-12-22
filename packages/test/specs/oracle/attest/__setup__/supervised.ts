import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// invariant: the command given runs with a temporary folder of its own, removed when the command ends and when it is
// stopped from outside: the command waits on real programs and could not hear the signal itself, so this process does,
// ends it with everything it started, and removes the folder.
const folder = mkdtempSync(join(tmpdir(), 'attest-'));
const run = Bun.spawn(process.argv.slice(2), {
    detached: true,
    env: { ...process.env, TMPDIR: folder },
    stdio: ['ignore', 'inherit', 'inherit'],
});
let stopped = false;
const stop = (): void => {
    stopped = true;
    process.kill(-run.pid, 'SIGKILL');
};
for (const signal of ['SIGHUP', 'SIGINT', 'SIGTERM'] as const) {
    process.on(signal, stop);
}
const ended = await run.exited;
rmSync(folder, { force: true, recursive: true });
process.exitCode = stopped ? 1 : ended;
