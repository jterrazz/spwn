import { createHash } from 'node:crypto';
import {
    existsSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// value: the engine's entry, and the command line's, each run by the Bun that runs the proof.
const entry = fileURLToPath(new URL('../../../engine.bin.ts', import.meta.url));
const cli = fileURLToPath(new URL('../../../../cli/spwn.bin.ts', import.meta.url));

const made: string[] = [];

// invariant: the homes a proof made are removed when its file ends, a folder closed to its owner opened first.
export function unmade(): void {
    for (const home of made) {
        rmSync(home, { force: true, recursive: true });
    }
    made.length = 0;
}

// invariant: a home of the proof's own under `/tmp` resolved, so the engine's socket path stays under 104 bytes.
export function homed(): string {
    const home = realpathSync(mkdtempSync('/tmp/w'));
    made.push(home);
    return home;
}

// value: the place of an engine in a home: the root of state, the folder of its state, its socket and its lock, the
// folder of its data and the folder of its machines inside it.
export type Place = {
    readonly data: string;
    readonly home: string;
    readonly lock: string;
    readonly machines: string;
    readonly root: string;
    readonly socket: string;
    readonly state: string;
};

export function placed(home: string = homed()): Place {
    const root = join(home, '.local', 'state');
    const state = join(root, 'spwn-next');
    const data = join(home, '.local', 'share', 'spwn-next');
    return {
        data,
        home,
        lock: join(state, 'engine.lock'),
        machines: join(data, 'vms'),
        root,
        socket: join(state, 'engine.sock'),
        state,
    };
}

// value: the home and what is added, Bun's own cache off: a built program writes none under the home.
function environment(home: string, adds: Readonly<Record<string, string>>): Record<string, string> {
    return { BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0', ...adds, HOME: home };
}

// value: what a run of the engine's entry said, its stdin closed at once.
export function refusedIn(
    home: string,
    adds: Readonly<Record<string, string>> = {},
): { exit: number; stderr: string; stdout: string } {
    const run = Bun.spawnSync([process.execPath, entry], {
        cwd: '/',
        env: environment(home, adds),
        stdin: 'ignore',
        timeout: 20_000,
    });
    return { exit: run.exitCode, stderr: run.stderr.toString(), stdout: run.stdout.toString() };
}

// value: the engine's entry started in a home, its stdin held.
export function opened(
    home: string,
    adds: Readonly<Record<string, string>> = {},
): Bun.Subprocess<'pipe', 'ignore', 'pipe'> {
    return Bun.spawn([process.execPath, entry], {
        cwd: '/',
        env: environment(home, adds),
        stderr: 'pipe',
        stdin: 'pipe',
        stdout: 'ignore',
    });
}

// value: what the command line said when asked in a home.
export function told(
    home: string,
    args: readonly string[],
    adds: Readonly<Record<string, string>> = {},
): { exit: number; stderr: string; stdout: string } {
    const run = Bun.spawnSync([process.execPath, cli, ...args], {
        cwd: '/',
        env: environment(home, adds),
        stdin: 'ignore',
        timeout: 20_000,
    });
    return { exit: run.exitCode, stderr: run.stderr.toString(), stdout: run.stdout.toString() };
}

// value: whether a socket at that path takes a connection, which is closed at once.
export async function answers(path: string): Promise<boolean> {
    try {
        const connected = await Bun.connect({ socket: { data: () => undefined }, unix: path });
        connected.end();
        return true;
    } catch {
        return false;
    }
}

// value: whether the condition holds within ten seconds, asked again every 50 milliseconds.
export async function soon(holds: () => boolean | Promise<boolean>): Promise<boolean> {
    for (let tries = 0; tries < 200; tries += 1) {
        if (await holds()) {
            return true;
        }
        await Bun.sleep(50);
    }
    return false;
}

// value: the pid the engine wrote in its lock, the one that holds the socket.
export function pidOf(place: Place): number {
    return Number(readFileSync(place.lock, 'utf8').trim());
}

export function alive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

// value: the code an engine ended with within two seconds, or `hung`; one still running then is killed with SIGKILL.
export async function endedWithin(engine: Bun.Subprocess): Promise<'hung' | number> {
    const ended = await Promise.race([engine.exited, Bun.sleep(2000).then(() => 'hung' as const)]);
    engine.kill('SIGKILL');
    return ended;
}

// value: a socket another program answers on, which no engine holds the lock of, and its file's identity.
export function listening(socket: string): {
    readonly identity: string;
    readonly stop: () => void;
} {
    mkdirSync(dirname(socket), { mode: 0o700, recursive: true });
    const listener = Bun.listen({
        socket: {
            data: () => undefined,
            open: (one) => {
                one.end();
            },
        },
        unix: socket,
    });
    return {
        identity: identityOf(socket),
        stop: () => {
            listener.stop(true);
        },
    };
}

export function identityOf(path: string): string {
    const stat = lstatSync(path, { throwIfNoEntry: false });
    return stat === undefined ? '' : `${String(stat.dev)}:${String(stat.ino)}`;
}

// value: what a path of a home is, read to the byte: its kind and mode, its time of change, and its content.
type Entry = { readonly changed: number; readonly mode: number; readonly sum: string };

export function inventory(home: string): ReadonlyMap<string, Entry> {
    const all = new Map<string, Entry>();
    const walk = (folder: string): void => {
        for (const name of readdirSync(folder)) {
            const at = join(folder, name);
            const stat = lstatSync(at);
            all.set(relative(home, at), {
                changed: stat.isDirectory() ? 0 : stat.mtimeMs,
                mode: stat.mode,
                sum: stat.isFile()
                    ? createHash('sha256').update(readFileSync(at)).digest('hex')
                    : '',
            });
            if (stat.isDirectory()) {
                walk(at);
            }
        }
    };
    walk(home);
    return all;
}

function same(was: Entry, now: Entry | undefined): boolean {
    return (
        now !== undefined &&
        now.mode === was.mode &&
        now.sum === was.sum &&
        now.changed === was.changed
    );
}

// value: the four folders the engine may write in a home.
const own = [
    '.config/spwn-next',
    '.local/share/spwn-next',
    '.local/state/spwn-next',
    '.cache/spwn-next',
];

function ownPath(name: string): boolean {
    return own.some((folder) => name === folder || name.startsWith(`${folder}/`));
}

// value: what moved in a home between two inventories: a path taken before that is gone or changed, and a new path
// that `allowed` does not let be made.
export function moved(
    before: ReadonlyMap<string, Entry>,
    after: ReadonlyMap<string, Entry>,
    allowed: (name: string) => boolean = ownPath,
): readonly string[] {
    const found: string[] = [];
    for (const [name, was] of before) {
        if (!same(was, after.get(name))) {
            found.push(`${name}: removed or changed`);
        }
    }
    for (const name of after.keys()) {
        if (!before.has(name) && !allowed(name)) {
            found.push(`${name}: written`);
        }
    }
    return found.toSorted();
}

// value: what a refused engine moved in its home: a new path but the folder of its state, its lock and the folder its
// door is loaded from (`divergences.md`, "The files left"), and a pid written in its lock.
export function left(place: Place, before: ReadonlyMap<string, Entry>): readonly string[] {
    const kept = new Set(
        [place.state, place.lock, join(place.state, 'door')].map((one) =>
            relative(place.home, one),
        ),
    );
    const found = [...moved(before, inventory(place.home), (name) => kept.has(name))];
    if (existsSync(place.lock) && lstatSync(place.lock).isFile()) {
        const raw = readFileSync(place.lock, 'utf8');
        if (raw !== '') {
            found.push(`the refused engine wrote ${JSON.stringify(raw)} in its lock`);
        }
    }
    return found;
}

// value: another program's folder of state laid under the root of state of a place, which no engine of this tree owns.
export function theirs(at: string): string {
    for (const [name, content] of [
        ['engine.lock', '41\n'],
        ['settings.yaml', 'theme: dark\n'],
        ['machines/dev/config.json', '{"os":"linux"}\n'],
    ] as const) {
        mkdirSync(dirname(join(at, name)), { mode: 0o700, recursive: true });
        writeFileSync(join(at, name), content, { mode: 0o600 });
    }
    return at;
}
