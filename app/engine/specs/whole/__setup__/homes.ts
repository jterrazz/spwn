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
import { homedir, userInfo } from 'node:os';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// value: the engine's entry, and the command line's, each run by the Bun that runs the proof.
const entry = fileURLToPath(new URL('../../../engine.bin.ts', import.meta.url));
const cli = fileURLToPath(new URL('../../../../cli/spwn.bin.ts', import.meta.url));

// value: the root of the tree, where a tool of the build runs.
const tree = fileURLToPath(new URL('../../../../../', import.meta.url));

const made: string[] = [];
const running = new Set<Bun.Subprocess>();

// value: the code a run ended with, or `hung` when it did not end within the milliseconds given.
async function endedIn(run: Bun.Subprocess, milliseconds: number): Promise<'hung' | number> {
    return await Promise.race([
        run.exited,
        Bun.sleep(milliseconds).then(() => 'hung' as const),
    ]);
}

// invariant: a run never outlives its proof: one still running when the proof's file ends, an engine held open and
// never closed among them, is sent SIGTERM then and killed two seconds later, so the end of the proof never waits on
// it; then the homes the proof made are removed.
export async function unmade(): Promise<void> {
    for (const run of running) {
        if (run.exitCode === null && run.signalCode === null) {
            run.kill('SIGTERM');
            if ((await endedIn(run, 2000)) === 'hung') {
                run.kill('SIGKILL');
                await run.exited;
            }
        }
    }
    running.clear();
    for (const home of made) {
        rmSync(home, { force: true, recursive: true });
    }
    made.length = 0;
}

// value: the folder the homes of the runs are made in, `/tmp` resolved, as macOS links it to `/private/tmp`: short,
// so the socket of an engine in a home made there stays under the 104 bytes a socket path may hold on macOS.
function shortRoot(): string {
    return realpathSync('/tmp');
}

// invariant: a home of the proof's own in the short root, named `w` then the six characters `mkdtemp` adds, open to
// its owner alone.
export function homed(): string {
    const home = realpathSync(mkdtempSync(join(shortRoot(), 'w')));
    made.push(home);
    return home;
}

// value: a path with every link followed, a part not there kept as written under its parent resolved.
function resolved(folder: string): string {
    try {
        return realpathSync(folder);
    } catch {
        const parent = dirname(folder);
        return parent === folder ? folder : join(resolved(parent), basename(folder));
    }
}

function within(folder: string, root: string): boolean {
    const path = relative(root, folder);
    return path !== '..' && !path.startsWith('../') && !isAbsolute(path);
}

// value: the homes of whoever runs the proof: the one the system names for this process and the one of its account.
export function ownHomes(): readonly string[] {
    return [homedir(), userInfo().homedir].filter((one) => one !== '').map(resolved);
}

// invariant: a folder of the short root is a home only inside one `homed` made: right under the root, named `w` then
// six letters or digits, a folder and no link, owned by whoever runs the proof and open to no one else.
function homedIn(folder: string, short: string): boolean {
    if (folder === short || !within(folder, short)) {
        return false;
    }
    const first = relative(short, folder).split('/')[0] ?? '';
    if (!/^w[A-Za-z0-9]{6}$/u.test(first)) {
        return false;
    }
    const stat = lstatSync(join(short, first), { throwIfNoEntry: false });
    return (
        stat !== undefined &&
        stat.isDirectory() &&
        (stat.mode & 0o777) === 0o700 &&
        stat.uid === process.getuid?.()
    );
}

// value: the variables that lead a program out of the home it is handed, to the keys or the folders of whoever runs
// the proof.
const leading = ['SSH_AUTH_SOCK', 'SSH_AGENT_PID', 'GNUPGHOME', 'SPWN_HOME', 'TMPDIR'];

// invariant: a run of the program never reaches the home of whoever runs the proof, its `.ssh` or its keychain, which
// a home holds. It is refused unless its environment is written whole, names one home that is a folder `homed` made
// or lies inside one, and none of the real ones, keeps every folder of the system it names inside that home, and
// carries no variable that leads out of it. What is refused is said in one sentence; a run that may go says nothing.
export function homeless(env: readonly string[] | undefined): string {
    if (env === undefined) {
        return 'the run inherits the environment of the proof, and with it its home';
    }
    const pairs = env.map((pair) => {
        const at = pair.indexOf('=');
        return at === -1 ? [pair, ''] : [pair.slice(0, at), pair.slice(at + 1)];
    });
    const homes = pairs.filter(([name]) => name === 'HOME').map(([, value]) => value ?? '');
    if (homes.length !== 1) {
        return `the run names ${String(homes.length)} homes, and a run names one, made for it`;
    }
    const named = homes[0] ?? '';
    const home = resolved(named);
    if (ownHomes().includes(home)) {
        return `the home of the run, ${named}, is the real home of whoever runs the proof`;
    }
    if (!homedIn(home, shortRoot())) {
        return `the home of the run, ${named}, is in no folder homed made in ${shortRoot()}`;
    }
    for (const [name = '', value = ''] of pairs) {
        if (leading.includes(name)) {
            return `the run carries ${name}, which leads out of its home`;
        }
        if (name.startsWith('XDG_') && !within(resolved(value), home)) {
            return `the run keeps ${name} at ${value}, outside its home`;
        }
    }
    return '';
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

// value: the environment a run is handed, written whole: Bun's own cache off, since a built program writes none under
// the home, what the story adds, and the home made for the run. Nothing else of the proof's own environment reaches
// the program: no home, no folder of its own, no agent of keys.
export function apart(home: string, adds: Readonly<Record<string, string>> = {}): readonly string[] {
    return [
        'BUN_RUNTIME_TRANSPILER_CACHE_PATH=0',
        ...Object.entries(adds).map(([name, value]) => `${name}=${value}`),
        `HOME=${home}`,
    ];
}

// value: an environment written whole as the variables a process reads, the last of two of one name taken.
function variables(env: readonly string[]): Record<string, string> {
    return Object.fromEntries(
        env.map((pair) => [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]),
    );
}

// invariant: the one way a proof starts a run that keeps going: with the environment `apart` writes for the home it
// is handed, refused by `homeless` before anything runs, and ended with the proof's file at the latest (`unmade`).
function spawned<Out extends 'ignore' | 'pipe'>(
    argv: readonly string[],
    home: string,
    adds: Readonly<Record<string, string>>,
    stdout: Out,
): Bun.Subprocess<'pipe', Out, 'pipe'> {
    const env = apart(home, adds);
    const refused = homeless(env);
    if (refused !== '') {
        throw new Error(`${argv.join(' ')}: ${refused}`);
    }
    const run = Bun.spawn([...argv], {
        cwd: '/',
        env: variables(env),
        stderr: 'pipe',
        stdin: 'pipe',
        stdout,
    });
    running.add(run);
    return run;
}

// value: what a run said, its stdin closed at once, with the environment `apart` writes, refused by `homeless` first.
function toldBy(
    argv: readonly string[],
    home: string,
    adds: Readonly<Record<string, string>>,
): { exit: number; stderr: string; stdout: string } {
    const env = apart(home, adds);
    const refused = homeless(env);
    if (refused !== '') {
        throw new Error(`${argv.join(' ')}: ${refused}`);
    }
    const run = Bun.spawnSync([...argv], {
        cwd: '/',
        env: variables(env),
        stdin: 'ignore',
        timeout: 20_000,
    });
    return { exit: run.exitCode, stderr: run.stderr.toString(), stdout: run.stdout.toString() };
}

// value: what a run of the engine's entry said, its stdin closed at once.
export function refusedIn(
    home: string,
    adds: Readonly<Record<string, string>> = {},
): { exit: number; stderr: string; stdout: string } {
    return toldBy([process.execPath, entry], home, adds);
}

// value: the engine's entry started in a home, its stdin held.
export function opened(
    home: string,
    adds: Readonly<Record<string, string>> = {},
): Bun.Subprocess<'pipe', 'ignore', 'pipe'> {
    return spawned([process.execPath, entry], home, adds, 'ignore');
}

// value: what the command line said when asked in a home.
export function told(
    home: string,
    args: readonly string[],
    adds: Readonly<Record<string, string>> = {},
): { exit: number; stderr: string; stdout: string } {
    return toldBy([process.execPath, cli, ...args], home, adds);
}

// value: a program of the system started in a home as the command line is, which keeps going.
export function started(
    home: string,
    argv: readonly string[],
    adds: Readonly<Record<string, string>> = {},
): Bun.Subprocess<'pipe', 'ignore', 'pipe'> {
    return spawned(argv, home, adds, 'ignore');
}

// invariant: a run of the command line that keeps answering is started as `told` starts one, and what it prints is
// read as it comes; it is interrupted as a person interrupts it, by SIGINT, Ctrl-C, when `interrupt` is called or the
// proof's file ends, killed two seconds later, and `interrupt` answers its status once it has ended, -1 when a signal
// ended it.
export function following(
    home: string,
    args: readonly string[],
    adds: Readonly<Record<string, string>> = {},
): { readonly interrupt: () => Promise<number>; readonly said: () => string } {
    const run = spawned([process.execPath, cli, ...args], home, adds, 'pipe');
    let text = '';
    const decoder = new TextDecoder();
    const reading = (async () => {
        for await (const chunk of run.stdout) {
            text += decoder.decode(chunk, { stream: true });
        }
    })();
    return {
        interrupt: async () => {
            run.kill('SIGINT');
            if ((await endedIn(run, 2000)) === 'hung') {
                run.kill('SIGKILL');
            }
            await run.exited;
            await reading;
            return run.signalCode === null ? (run.exitCode ?? -1) : -1;
        },
        said: () => text,
    };
}

// value: what a tool of the build answered, run from the root of the tree, `bun` being the Bun that runs the proof.
export function inTree(
    words: readonly string[],
    env?: Readonly<Record<string, string>>,
): { exit: number; stderr: string; stdout: string } {
    const [first = '', ...rest] = words;
    const run = Bun.spawnSync([first === 'bun' ? process.execPath : first, ...rest], {
        cwd: tree,
        ...(env === undefined ? {} : { env: { ...env } }),
        timeout: 120_000,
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
