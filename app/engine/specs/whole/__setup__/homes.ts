import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { apart, homeless, shortRoot, variables } from './apart.ts';

// value: the engine's entry, and the command line's, each run by the Bun that runs the proof.
const entry = fileURLToPath(new URL('../../../engine.bin.ts', import.meta.url));
const cli = fileURLToPath(new URL('../../../../cli/spwn.bin.ts', import.meta.url));

// value: the root of the tree, where a tool of the build runs.
const tree = fileURLToPath(new URL('../../../../../', import.meta.url));

const made: string[] = [];
const running = new Set<Bun.Subprocess>();

async function hungAfter(milliseconds: number): Promise<'hung'> {
    await Bun.sleep(milliseconds);
    return 'hung';
}

// value: the code a run ended with, or `hung` when it did not end within the milliseconds given.
async function endedIn(run: Bun.Subprocess, milliseconds: number): Promise<'hung' | number> {
    return await Promise.race([run.exited, hungAfter(milliseconds)]);
}

// value: the pids and command lines of the processes of this computer whose command line names a folder of those given.
function livingIn(folders: readonly string[]): { readonly line: string; readonly pid: number }[] {
    const listed = Bun.spawnSync(['/bin/ps', '-axo', 'pid=,command=']).stdout.toString();
    const found: { line: string; pid: number }[] = [];
    for (const line of listed.split('\n')) {
        const [pid = ''] = line.trim().split(' ');
        if (folders.some((folder) => line.includes(`${folder}/`)) && Number(pid) !== process.pid) {
            found.push({ line: line.trim(), pid: Number(pid) });
        }
    }
    return found;
}

// invariant: a run never outlives its proof: one still running when the proof's file ends, an engine held open and
// never closed among them, is sent SIGTERM then and killed two seconds later, so the end of the proof never waits on
// it; what a run started, a `tart` of the engine's own place in a home of the proof, is gone within two seconds of it,
// or killed then and the proof fails; then the homes the proof made are removed.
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
    await soon(() => livingIn(made).length === 0, 40);
    const left = livingIn(made);
    for (const stray of left) {
        process.kill(stray.pid, 'SIGKILL');
    }
    for (const home of made) {
        rmSync(home, { force: true, recursive: true });
    }
    made.length = 0;
    if (left.length > 0) {
        throw new Error(`a run outlived its proof: ${left.map((stray) => stray.line).join('; ')}`);
    }
}

// invariant: a home of the proof's own in the short root, named `w` then the six characters `mkdtemp` adds, open to
// its owner alone.
export function homed(): string {
    const folder = mkdtempSync(join(shortRoot(), 'w'));
    const home = realpathSync(folder);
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

// invariant: the one way a proof starts a run that keeps going: with the environment `apart` writes for the home it
// is handed, refused by `homeless` before anything runs, and ended with the proof's file at the latest (`unmade`).
function spawned<Out extends 'ignore' | 'pipe'>(
    argv: readonly string[],
    home: string,
    adds: Readonly<Record<string, string>>,
    how: { readonly cwd?: string; readonly stdout: Out },
): Bun.Subprocess<'pipe', Out, 'pipe'> {
    const env = apart(home, adds);
    const refused = homeless(env);
    if (refused !== '') {
        throw new Error(`${argv.join(' ')}: ${refused}`);
    }
    const run = Bun.spawn([...argv], {
        cwd: how.cwd ?? '/',
        env: variables(env),
        stderr: 'pipe',
        stdin: 'pipe',
        stdout: how.stdout,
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

// value: the engine's entry started in a home, its stdin held, in the project whose configuration.yaml it reads.
export function opened(
    home: string,
    adds: Readonly<Record<string, string>> = {},
    project = '/',
): Bun.Subprocess<'pipe', 'ignore', 'pipe'> {
    return spawned([process.execPath, entry], home, adds, { cwd: project, stdout: 'ignore' });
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
    return spawned(argv, home, adds, { stdout: 'ignore' });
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
    const run = spawned([process.execPath, cli, ...args], home, adds, { stdout: 'pipe' });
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

// value: an entry of the program, the engine's or the command line's, by its path.
const programEntry = /(?:^|\/)(?:engine|spwn)\.bin\.ts$/u;

// value: the entry of the program the words run, the program they name first, or the file Bun runs, its flags
// passed over and `run` read through; none when they build or read it.
function runEntry(words: readonly string[]): string | undefined {
    const [first = '', ...rest] = words;
    if (first !== 'bun' && first !== process.execPath) {
        return programEntry.test(first) ? first : undefined;
    }
    const [verb = '', next = ''] = rest.filter((word) => !word.startsWith('-'));
    const ran = verb === 'run' ? next : verb;
    return programEntry.test(ran) ? ran : undefined;
}

// invariant: what a tool of the build answered, run from the root of the tree, `bun` being the Bun that runs the
// proof; a tool is never the program: words that run an entry of the engine or of the command line are refused
// before anything runs, so a run of the program goes through the runners and the home they hand it.
export function inTree(
    words: readonly string[],
    env?: Readonly<Record<string, string>>,
): { exit: number; stderr: string; stdout: string } {
    const named = runEntry(words);
    if (named !== undefined) {
        throw new Error(
            `${words.join(' ')}: ${named} is an entry of the program, which told and the runners of the homes alone run`,
        );
    }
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

// invariant: an engine that answered a call is past its start; a bound socket is not.
export async function served(home: string): Promise<boolean> {
    return await soon(() => told(home, ['status']).exit === 0);
}

// value: whether the condition holds within ten seconds, or within the tries given, asked again every 50 milliseconds.
export async function soon(holds: () => boolean | Promise<boolean>, tries = 200): Promise<boolean> {
    for (let tried = 0; tried < tries; tried += 1) {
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
