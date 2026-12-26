import {
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

import { budgetsFile, budgetsOf, judged, systems } from '../../__setup__/budgets.ts';
import type { System } from '../../__setup__/budgets.ts';
import { paced } from '../../__setup__/paced.ts';
import { kept, megabytes, memory } from './memory.ts';
import { opening } from './opening.ts';

const [system = '', given = '', called = '', bundled = ''] = process.argv.slice(2);
const [engine = '', cli = '', bundle = ''] = [given, called, bundled].map((path) =>
    path === '' ? '' : resolve(path),
);

const tree = resolve(import.meta.dir, '../../../..');

// value: how the engine is weighed, as `specs/acceptance/beside-today/weight.sh` weighs it: memory 5 s after it first
// answers, after 300 s idle, what it kept of 100 calls a second for 30 s (the least read over the 2 s after the load,
// the most read under it, every half second, is said beside as information), and 30 s after the load; the command
// line's time the median of 50 warm runs after 5 not counted.
const settle = 5000;
const idle = 300_000;
const pace = 100;
const loaded = 30_000;
const keeping = 2000;
const after = 30_000;
const runs = 50;
const warmups = 5;

const line = '{"call":"engine.status","input":{}}\n';
const paths = '/usr/bin:/bin:/usr/sbin:/sbin';

function isSystem(word: string): word is System {
    return systems.some((one) => one === word);
}

// value: why this host may not run the gate, or nothing: a marked throwaway Linux guest, or a virtual Mac, never a Mac
// a person uses.
function refusal(on: System): string | undefined {
    const host = process.platform === 'darwin' ? 'macos' : 'linux';
    if (host !== on) {
        return `the ${on} budgets are measured on ${on}, and this host runs ${host}`;
    }
    if (on === 'linux') {
        return statSync('/var/tmp/spwn-proof-guest', { throwIfNoEntry: false }) === undefined
            ? 'make weight runs on a marked throwaway Linux guest alone'
            : undefined;
    }
    const virtual = Bun.spawnSync(['/usr/sbin/sysctl', '-n', 'kern.hv_vmm_present'])
        .stdout.toString()
        .trim();
    return virtual === '1' ? undefined : 'make mac-weight runs in a virtual Mac alone';
}

// value: the engine's memory in megabytes at this moment, as its system's budgets count it.
async function held(on: System, pid: number, home: string): Promise<number | undefined> {
    const read = await memory(on, pid, home);
    return read.now;
}

// value: the bytes a file takes, or every file under a folder, no link followed; nothing when there is none.
function sizeOf(path: string): number | undefined {
    const found = lstatSync(path, { throwIfNoEntry: false });
    if (found === undefined) {
        return undefined;
    }
    if (!found.isDirectory()) {
        return found.size;
    }
    return readdirSync(path).reduce((sum, name) => sum + (sizeOf(join(path, name)) ?? 0), 0);
}

// value: the median time of a command run warm from `/` in an environment of its home, LANG and the system's PATH
// alone, or nothing when one run did not exit 0, since a command that failed weighed nothing it is meant to.
function timed(command: readonly string[], home: string): number | undefined {
    const taken: number[] = [];
    for (let run = 0; run < warmups + runs; run += 1) {
        const from = performance.now();
        const ran = Bun.spawnSync([...command], {
            cwd: '/',
            env: { HOME: home, LANG: 'en_US.UTF-8', PATH: paths },
            stderr: 'ignore',
            stdout: 'ignore',
        });
        const took = performance.now() - from;
        if (ran.exitCode !== 0) {
            return undefined;
        }
        if (run >= warmups) {
            taken.push(took);
        }
    }
    taken.sort((one, other) => one - other);
    return taken[Math.floor((taken.length - 1) / 2)];
}

// value: whether one line asked on the engine's socket was answered within 5 s.
async function ask(socket: string): Promise<boolean> {
    const heard = Promise.withResolvers<boolean>();
    let read = '';
    const late = setTimeout(() => {
        heard.resolve(false);
    }, 5000);
    try {
        await Bun.connect({
            socket: {
                close(): void {
                    heard.resolve(read.includes('"answer"'));
                },
                data(open, part): void {
                    read += part.toString();
                    if (read.includes('\n')) {
                        open.end();
                    }
                },
                error(): void {
                    heard.resolve(false);
                },
                open(open): void {
                    open.write(line);
                },
            },
            unix: socket,
        });
    } catch {
        heard.resolve(false);
    }
    const answer = await heard.promise;
    clearTimeout(late);
    return answer;
}

// value: the engine answered within 20 s of its start, or not.
async function answered(socket: string): Promise<boolean> {
    const from = performance.now();
    while (performance.now() - from < 20_000) {
        if (statSync(socket, { throwIfNoEntry: false }) !== undefined && (await ask(socket))) {
            return true;
        }
        await Bun.sleep(20);
    }
    return false;
}

// value: the memory the engine kept of a load, read over the 2 s after it ended as `kept` says, and the most it held
// while it was asked 100 lines a second for 30 s; nothing for either when one line went unanswered, since a load the
// engine did not carry weighs nothing.
async function underLoad(
    on: System,
    pid: number,
    socket: string,
    home: string,
): Promise<{ readonly kept: number | undefined; readonly most: number | undefined }> {
    let most = 0;
    const load = { sampling: true };
    const sampler = (async (): Promise<void> => {
        while (load.sampling) {
            most = Math.max(most, (await held(on, pid, home)) ?? 0);
            await Bun.sleep(500);
        }
    })();
    const asked: Promise<boolean>[] = [];
    const every = 1000 / pace;
    const from = performance.now();
    for (let sent = 0; sent < (pace * loaded) / 1000; sent += 1) {
        const wait = from + sent * every - performance.now();
        if (wait > 0) {
            await Bun.sleep(wait);
        }
        asked.push(ask(socket));
    }
    const all = await Promise.all(asked);
    load.sampling = false;
    await sampler;
    const readings: (number | undefined)[] = [];
    const ended = performance.now();
    while (performance.now() - ended < keeping) {
        readings.push(await held(on, pid, home));
        await Bun.sleep(100);
    }
    const failed = all.filter((one) => !one).length;
    process.stdout.write(
        `load: ${String(all.length)} lines asked, ${String(failed)} unanswered; read after it: ${readings.map((one) => (one === undefined ? 'nothing' : one.toFixed(1))).join(' ')} MB\n`,
    );
    return failed === 0 && most > 0
        ? { kept: kept(readings), most }
        : { kept: undefined, most: undefined };
}

// invariant: the engine runs from `/` in a home of its own made for the run and removed after, with an environment of
// that home, LANG, the system's PATH and the collector's pace alone, as the app starts it, its stdin held open; it is ended however the
// measure ends.
async function weighEngine(on: System, measured: Map<string, number | undefined>): Promise<void> {
    const named = (when: string): string =>
        `${on === 'linux' ? 'engine-rss' : 'engine-footprint'}-${when}`;
    const home = realpathSync(mkdtempSync('/tmp/spwn-weight-'));
    mkdirSync(join(home, '.local', 'bin'), { mode: 0o700, recursive: true });
    mkdirSync(join(home, '.ssh'), { mode: 0o700 });
    const socket = join(home, '.local', 'state', 'spwn-next', 'engine.sock');
    const log = join(tree, '.artifacts', 'weight', `${system}-engine`);
    const started = Bun.spawn([engine, 'internal', 'engine'], {
        cwd: '/',
        env: { ...paced(), HOME: home, LANG: 'en_US.UTF-8', PATH: paths },
        stderr: Bun.file(`${log}.err`),
        stdin: 'pipe',
        stdout: Bun.file(`${log}.out`),
    });
    try {
        if (!(await answered(socket))) {
            process.stdout.write(`the engine never answered: ${log}.err\n`);
            return;
        }
        await Bun.sleep(settle);
        measured.set(named('start'), await held(on, started.pid, home));
        measured.set('cli-status', timed([cli, 'status'], home));
        await Bun.sleep(idle);
        measured.set(named('idle'), await held(on, started.pid, home));
        const load = await underLoad(on, started.pid, socket, home);
        measured.set(named('load'), load.kept);
        process.stdout.write(
            `information, no budget: ${named('load')} most under the load ${load.most === undefined ? 'nothing' : load.most.toFixed(1)} MB\n`,
        );
        await Bun.sleep(after - keeping);
        const last = await memory(on, started.pid, home);
        measured.set(named('after-load'), last.now);
        if (on === 'macos') {
            measured.set(named('peak'), last.peak);
        }
    } finally {
        started.kill('SIGTERM');
        const hard = setTimeout(() => {
            started.kill('SIGKILL');
        }, 3000);
        await started.exited;
        clearTimeout(hard);
        rmSync(home, { force: true, recursive: true });
    }
}

async function weighed(on: System): Promise<number> {
    const budgets = budgetsOf(readFileSync(join(tree, budgetsFile), 'utf8'));
    if (budgets.refused.length > 0) {
        process.stdout.write(`${budgets.refused.join('\n')}\n`);
        return 1;
    }
    mkdirSync(join(tree, '.artifacts', 'weight'), { recursive: true });
    const measured = new Map<string, number | undefined>([
        ['engine-size', megabytes(sizeOf(engine) ?? 0)],
        ['cli-size', megabytes(sizeOf(cli) ?? 0)],
        ['cli-version', timed([cli, '--version'], '/nonexistent')],
    ]);
    if (on === 'macos') {
        measured.set('bundle-size', megabytes(sizeOf(bundle) ?? 0));
    }
    await weighEngine(on, measured);
    const opened = on === 'linux' ? 'engine-rss-opening' : 'engine-footprint-opening';
    measured.set(opened, await opening(on, engine));
    const verdict = judged(budgets.budgets, on, measured);
    const written = [...measured].map(
        ([name, value]) => `${name} ${on} ${value === undefined ? 'nothing' : value.toFixed(1)}`,
    );
    writeFileSync(
        join(tree, '.artifacts', 'weight', `${on}-measured.txt`),
        `${written.join('\n')}\n`,
    );
    process.stdout.write(`${verdict.said.join('\n')}\n`);
    return verdict.red.length === 0 ? 0 : 1;
}

// value: the gate's exit: 0 when every budget held, 1 when one is red, 2 when it was refused before it weighed.
async function gate(): Promise<number> {
    if (!isSystem(system) || engine === '' || cli === '' || (system === 'macos' && bundle === '')) {
        process.stdout.write(
            'refused: the gate is given linux or macos, the engine and the command line built to ship, and on macos the app bundle\n',
        );
        return 2;
    }
    const refused = refusal(system);
    if (refused !== undefined) {
        process.stdout.write(`refused: ${refused}\n`);
        return 2;
    }
    return await weighed(system);
}

process.exitCode = await gate();
