import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// value: the engine's entry, and the command line's, each run by the Bun that runs the proof.
export const entry = fileURLToPath(new URL('../../engine.bin.ts', import.meta.url));
const cli = fileURLToPath(new URL('../../../cli/spwn.bin.ts', import.meta.url));

// value: what the command line says when asked in a home, Bun's own cache off, as a built program writes none there.
export function told(
    home: string,
    args: readonly string[],
): { exit: number; stderr: string; stdout: string } {
    const done = Bun.spawnSync([process.execPath, cli, ...args], {
        env: { BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0', HOME: home },
    });
    return {
        exit: done.exitCode ?? -1,
        stderr: done.stderr.toString(),
        stdout: done.stdout.toString(),
    };
}

// value: a status told of an engine that answers, never of a home where none is open.
function open(one: { exit: number; stdout: string }): boolean {
    return one.exit === 0 && field(dataOf(one.stdout), 'open') === true;
}

// value: the status the command line tells as data once an engine answers in this home, asked again for up to five
// seconds.
export async function answered(
    home: string,
): Promise<{ exit: number; stderr: string; stdout: string }> {
    let said = told(home, ['status', '--json']);
    for (let tries = 0; tries < 100 && !open(said); tries += 1) {
        await Bun.sleep(50);
        said = told(home, ['status', '--json']);
    }
    return said;
}

// invariant: the socket can answer before the fleet has written its own configuration. Shutdown proofs that
// check the exact state folder let the engine open the fleet first, even on a first run.
export async function fleetOpened(home: string): Promise<void> {
    const folder = join(stateOf(home), 'ssh');
    for (let tries = 0; tries < 100 && !existsSync(folder); tries += 1) {
        await Bun.sleep(50);
    }
}

// value: the exact state after the fleet opens and shuts down, including the enclave's wrapped key on macOS.
export const closedState =
    process.platform === 'darwin'
        ? ['device.key', 'door', 'engine.lock', 'logs', 'memory.db', 'ssh']
        : ['door', 'engine.lock', 'logs', 'memory.db', 'ssh'];

// value: the names in the engine's folder of state, sorted: the order a folder lists them in is its file system's.
export function listed(home: string): readonly string[] {
    return readdirSync(stateOf(home)).toSorted();
}

export function field(of: unknown, key: string): unknown {
    return typeof of === 'object' && of !== null ? Reflect.get(of, key) : undefined;
}

// value: the data the command line printed as JSON, asked with `--json`.
export function dataOf(stdout: string): unknown {
    const read: unknown = stdout === '' ? undefined : JSON.parse(stdout);
    return field(read, 'data');
}

// value: the four fields of a status, whether the engine is open or closed.
export function fields(stdout: string): readonly unknown[] {
    const data = dataOf(stdout);
    return ['open', 'pid', 'since', 'socket'].map((name) => field(data, name));
}

function listOf(of: unknown): readonly unknown[] {
    return Array.isArray(of) ? (of as readonly unknown[]) : [];
}

// value: what `library list` printed of the source "yours": each kind, with the names of its files.
export function yoursListed(stdout: string): unknown {
    const yours = listOf(field(dataOf(stdout), 'sources')).find(
        (one) => field(one, 'source') === 'yours',
    );
    return listOf(field(yours, 'kinds')).map((kind) => [
        field(kind, 'kind'),
        listOf(field(kind, 'files')).map((file) => field(file, 'name')),
    ]);
}

export function stateOf(home: string): string {
    return join(home, '.local', 'state', 'spwn-next');
}

// value: the engine's entry started in a home from the folder `cwd`, its stdin held.
export function startedIn(home: string, cwd: string): Bun.Subprocess<'pipe', 'ignore', 'pipe'> {
    return Bun.spawn([process.execPath, entry], {
        cwd,
        env: { BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0', HOME: home },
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
