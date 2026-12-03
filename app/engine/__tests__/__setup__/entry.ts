import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// value: the engine's entry, and the command line's, each run by the Bun that runs the proof.
export const entry = fileURLToPath(new URL('../../engine.bin.ts', import.meta.url));
const cli = fileURLToPath(new URL('../../../cli/spwn.bin.ts', import.meta.url));

// value: what the command line says when asked in a home.
export function told(
    home: string,
    args: readonly string[],
): { exit: number; stderr: string; stdout: string } {
    const done = Bun.spawnSync([process.execPath, cli, ...args], { env: { HOME: home } });
    return { exit: done.exitCode, stderr: done.stderr.toString(), stdout: done.stdout.toString() };
}

// value: the status the command line tells as data once an engine answers in this home, asked again for up to five
// seconds.
export async function answered(
    home: string,
): Promise<{ exit: number; stderr: string; stdout: string }> {
    let said = told(home, ['status', '--json']);
    for (let tries = 0; tries < 100 && said.exit !== 0; tries += 1) {
        await Bun.sleep(50);
        said = told(home, ['status', '--json']);
    }
    return said;
}

export function stateOf(home: string): string {
    return join(home, '.local', 'state', 'spwn-next');
}

// value: the engine's entry started in a home from the folder `cwd`, its stdin held.
export function startedIn(home: string, cwd: string): Bun.Subprocess<'pipe', 'ignore', 'pipe'> {
    return Bun.spawn([process.execPath, entry], {
        cwd,
        env: { HOME: home },
        stderr: 'pipe',
        stdin: 'pipe',
        stdout: 'ignore',
    });
}

// value: the code an engine ended with within five seconds, or `hung`; one still running then is killed with SIGKILL,
// which no engine can ignore, so a proof never leaves one behind.
export async function endedWithin(engine: Bun.Subprocess): Promise<'hung' | number> {
    const ended = await Promise.race([engine.exited, Bun.sleep(5000).then(() => 'hung' as const)]);
    engine.kill('SIGKILL');
    return ended;
}
