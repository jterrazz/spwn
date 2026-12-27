import type { Tally } from '@spwn/core/engine/system';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
    homed,
    opened,
    placed,
    soon,
} from '../../../../apps/engine/specs/whole/__setup__/homes.ts';
import type { Place } from '../../../../apps/engine/specs/whole/__setup__/homes.ts';
import {
    call,
    guests,
    holding,
    ownTart,
} from '../../../../apps/engine/specs/whole/__setup__/life.ts';
import { paced } from '../../__setup__/paced.ts';
import { windowOf } from '../../__setup__/window.ts';
import type { Page } from '../../__setup__/window.ts';

const counting = fileURLToPath(new URL('counting.ts', import.meta.url));

// value: the states Spwn is at rest in, as a person meets them: the window closed with no machine, closed with one
// machine that runs, the page of machines open with that machine, and the page of this computer open with that machine
// and a clone of its owner's followed.
export const states = [
    'closed-no-machine',
    'closed-one-machine',
    'page-one-machine',
    'page-this-computer',
] as const;
export type State = (typeof states)[number];

// value: what one minute of a state took: what the engine's kernel counted, by reason; the programs the stand-in for
// `tart` saw started; the bytes the engine handed the system, those of its memory and of its sockets with them; the
// seconds of processor of the engine and of what it ran; the times one of its threads slept and woke.
// `loaded` says the machine was too loaded for the minute to be judged; `busy` is the share of its processors that
// anything but the engine and what it ran kept meanwhile.
export type Minute = {
    readonly busy: number;
    readonly counted: Tally;
    readonly handed: number;
    readonly launched: number;
    readonly loaded: boolean;
    readonly processor: number;
    readonly woken: number;
};

const guest: Readonly<Record<string, string>> = {
    cat: 'case "$1" in /proc/loadavg) echo 0.1 0 0 ;; /proc/meminfo) echo "MemTotal: 8192 kB"; echo "MemAvailable: 4096 kB" ;; /proc/diskstats) echo "8 0 vda 1 0 1 1 1 0 2048 1 0 1 1 0 0 0 0 0 0" ;; /proc/net/dev) echo "eth0: 4096 1 0 0 0 0 0 0 0 0 0 0 0 0 0 0" ;; esac\n',
    df: 'echo header; echo "/dev/vda 100 50 50 50% /"\n',
    nproc: 'echo 4\n',
    // value: the shell of the guest finds the programs of the proof alone.
    sh: `PATH="\${0%/*}" exec /bin/sh "$@"\n`,
    uname: 'echo Linux\n',
};

async function asked(place: Place, name: string, input: unknown): Promise<void> {
    const answer = await call(place, JSON.stringify({ call: name, input }));
    if (!answer.startsWith('{"answer"')) {
        throw new Error(`${name}: ${answer}`);
    }
}

async function started(place: Place): Promise<void> {
    const programs = join(place.machines, 'programs');
    mkdirSync(programs, { mode: 0o700, recursive: true });
    for (const [name, body] of Object.entries(guest)) {
        writeFileSync(join(programs, name), body);
    }
    await asked(place, 'machines.create', { image: 'base', name: 'dev' });
    await asked(place, 'machines.start', { name: 'dev' });
}

// value: a clone its owner keeps, one plugin in it, which the Library follows.
async function followed(place: Place, clone: string): Promise<void> {
    mkdirSync(join(clone, 'plugins'), { mode: 0o755, recursive: true });
    writeFileSync(join(clone, 'plugins', 'lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");
    const git = (...args: readonly string[]): void => {
        const ran = Bun.spawnSync(['git', '-C', clone, ...args], {
            env: {
                GIT_CONFIG_GLOBAL: '/dev/null',
                GIT_CONFIG_NOSYSTEM: '1',
                PATH: '/usr/bin:/bin',
            },
        });
        if (ran.exitCode !== 0) {
            throw new Error(`git ${args.join(' ')}: ${ran.stderr.toString()}`);
        }
    };
    const who = ['-c', 'user.name=a', '-c', 'user.email=a@example.com'];
    git('init', '-q', '-b', 'main');
    git('remote', 'add', 'origin', 'https://example.com/fleet.git');
    git('add', '.');
    git(...who, 'commit', '-q', '-m', 'one');
    const alone = Bun.spawnSync(['/bin/chmod', '-R', 'go-w', clone]);
    if (alone.exitCode !== 0) {
        throw new Error('the clone was left to others');
    }
    await asked(place, 'sources.add', { clone, name: 'fleet' });
}

// value: the programs started until now, as the stand-in for `tart` wrote each one down; a script handed to a guest
// takes several lines of that file, and only its first is a start.
function launched(runs: string): readonly string[] {
    const lines = existsSync(runs) ? readFileSync(runs, 'utf8').split('\n') : [];
    return lines.filter((line) => /^(?:exec dev|list) /u.test(line));
}

// value: the first beat of a machine asks it more than any after, and ends by a sample.
function sampled(runs: string): boolean {
    return existsSync(runs) && readFileSync(runs, 'utf8').includes('nproc');
}

async function tallied(pid: number, file: string): Promise<Tally> {
    rmSync(file, { force: true });
    process.kill(pid, 'SIGUSR2');
    if (!(await soon(() => existsSync(file)))) {
        throw new Error('the engine left no count');
    }
    const lines = readFileSync(file, 'utf8').split('\n');
    const each = (what: keyof Tally): Record<string, number> =>
        Object.fromEntries(
            lines
                .map((line) => line.split(' '))
                .filter(([of]) => of === what)
                .map(([, many, ...reason]) => [reason.join(' '), Number(many)] as const),
        );
    return { bytes: each('bytes'), programs: each('programs'), wakeups: each('wakeups') };
}

type Said = {
    readonly all: number;
    readonly busy: number;
    readonly bytes: number;
    readonly ran: number;
    readonly ticks: number;
    readonly waited: number;
    readonly woken: ReadonlyMap<string, number>;
};

// value: what Linux says of the process and of each of its threads: the times one slept and woke, the hundredths of a
// second of processor it and the programs it waited for took, the bytes it handed the system to write, how long its first
// thread ran and waited for a processor, and the hundredths of a second every processor had and spent.
function said(pid: number): Said {
    const folder = `/proc/${String(pid)}`;
    const text = (file: string): string => readFileSync(join(folder, file), 'utf8');
    const figure = (file: string, line: RegExp): number =>
        Number(line.exec(text(file))?.groups?.many);
    const threads = readdirSync(join(folder, 'task'));
    const spent = text('stat')
        .replace(/^.*\) /su, '')
        .split(' ');
    const [every = ''] = readFileSync('/proc/stat', 'utf8').split('\n');
    const [, ...had] = every.split(/\s+/u).map(Number);
    const all = had.slice(0, 8).reduce((sum, one) => sum + one, 0);
    const [ran = 0, waited = 0] = text('schedstat').split(' ').map(Number);
    return {
        all,
        busy: all - (had[3] ?? 0) - (had[4] ?? 0),
        bytes: figure('io', /^wchar: (?<many>\d+)$/mu),
        ran,
        ticks: spent.slice(11, 15).reduce((sum, one) => sum + Number(one), 0),
        waited,
        woken: new Map(
            threads.map((thread) => [
                thread,
                figure(`task/${thread}/status`, /^voluntary_ctxt_switches:\s+(?<many>\d+)$/mu),
            ]),
        ),
    };
}

// value: the wakeups between two looks, thread by thread: one that ended meanwhile takes its count away with it.
function wokenSince(before: Said, after: Said): number {
    return [...after.woken].reduce(
        (sum, [thread, many]) => sum + many - (before.woken.get(thread) ?? 0),
        0,
    );
}

function less(after: Tally, before: Tally): Tally {
    const each = (what: keyof Tally): Record<string, number> =>
        Object.fromEntries(
            Object.entries(after[what])
                .map(([why, many]) => [why, many - (before[what][why] ?? 0)] as const)
                .filter(([, many]) => many > 0),
        );
    return { bytes: each('bytes'), programs: each('programs'), wakeups: each('wakeups') };
}

type Watched = { readonly counts: string; readonly pid: number; readonly runs: string };

// invariant: the minute opens once no program was started for 8 s, so the work of a beat that a loaded machine
// drags out is never counted in the minute after it.
async function settled(runs: string): Promise<void> {
    const most = Date.now() + 40_000;
    let seen = launched(runs).length;
    let since = Date.now();
    while (Date.now() - since < 8000 && Date.now() < most) {
        await Bun.sleep(100);
        const now = launched(runs).length;
        since = now === seen ? since : Date.now();
        seen = now;
    }
}

// invariant: an engine that waited for a processor longer than it had one was on a machine too loaded to judge.
async function watched({ counts, pid, runs }: Watched): Promise<Minute> {
    await settled(runs);
    const starts = launched(runs).length;
    const before = [await tallied(pid, counts), said(pid)] as const;
    await Bun.sleep(60_000);
    const after = [said(pid), await tallied(pid, counts)] as const;
    const ticks = after[0].ticks - before[1].ticks;
    return {
        busy: (after[0].busy - before[1].busy - ticks) / (after[0].all - before[1].all),
        counted: less(after[1], before[0]),
        handed: after[0].bytes - before[1].bytes,
        launched: launched(runs).length - starts,
        loaded: after[0].waited - before[1].waited > after[0].ran - before[1].ran,
        processor: ticks / 100,
        woken: wokenSince(before[1], after[0]),
    };
}

// value: a process is at rest once its runtime has collected twice at the pace it is handed; a state with a machine is
// past the first by its first beat, and the one without waits for both.
const collecting = 100_000;

// value: the page each state has open, none with the window closed.
const pages: Readonly<Record<State, Page | undefined>> = {
    'closed-no-machine': undefined,
    'closed-one-machine': undefined,
    'page-one-machine': 'machines',
    'page-this-computer': 'this-computer',
};

// value: a minute of a state, and the one after it when the machine was too loaded during the first.
export async function minute(state: State): Promise<Minute> {
    const place = placed();
    const work = homed();
    const runs = join(work, 'runs');
    const counts = join(work, 'counts');
    ownTart(place, guests(runs));
    const base = join(place.machines, 'vms', 'base');
    mkdirSync(base, { mode: 0o700, recursive: true });
    writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
    const engine = opened(place.home, {
        ...paced(),
        BUN_OPTIONS: `--preload ${counting}`,
        PATH: '/usr/bin:/bin',
        SPWN_MACHINES_HYPERVISOR: 'tart',
        SPWN_PROOF_COUNTS: counts,
    });
    if (!(await soon(async () => await holding(place, engine)))) {
        throw new Error('the engine did not answer');
    }
    if (state === 'closed-no-machine') {
        await Bun.sleep(collecting);
    } else {
        await started(place);
        if (state === 'page-this-computer') {
            await followed(place, join(work, 'fleet'));
        }
        const most = Date.now() + 90_000;
        while (!sampled(runs) && Date.now() < most) {
            await Bun.sleep(100);
        }
    }
    // invariant: the page opens on a machine that runs, so its charts are watched all through the minute.
    const page = pages[state];
    const window = page === undefined ? undefined : windowOf(place, [], page);
    if (window !== undefined && !(await soon(() => window.listed().every((read) => read > 0)))) {
        throw new Error('the page drew no machine');
    }
    const watching = { counts, pid: engine.pid, runs };
    const first = await watched(watching);
    const judged = first.loaded ? await watched(watching) : first;
    window?.close();
    await engine.stdin.end();
    await engine.exited;
    return judged;
}
