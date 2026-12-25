import type { Tally } from '@spwn/core/engine/system';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { homed, opened, placed, soon } from '../../../../app/engine/specs/whole/__setup__/homes.ts';
import type { Place } from '../../../../app/engine/specs/whole/__setup__/homes.ts';
import {
    call,
    guests,
    holding,
    ownTart,
} from '../../../../app/engine/specs/whole/__setup__/life.ts';
import { windowOf } from '../../__setup__/window.ts';

const counting = fileURLToPath(new URL('counting.ts', import.meta.url));

// value: the states Spwn is at rest in, as a person meets them: the window closed with no machine, closed with one
// machine that runs, and the page of machines open with that machine.
export const states = ['closed-no-machine', 'closed-one-machine', 'page-one-machine'] as const;
export type State = (typeof states)[number];

// value: what one minute of a state took: what the engine's kernel counted, by reason; the programs the stand-in for
// `tart` saw started; the bytes the engine handed the system, those of its memory and of its sockets with them; the
// seconds of processor of the engine and of what it ran; the times one of its threads slept and woke.
export type Minute = {
    readonly counted: Tally;
    readonly handed: number;
    readonly launched: number;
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
    readonly bytes: number;
    readonly ticks: number;
    readonly woken: ReadonlyMap<string, number>;
};

// value: what Linux says of the process and of each of its threads: the times one slept and woke, the hundredths of a
// second of processor it and the programs it waited for took, and the bytes it handed the system to write.
function said(pid: number): Said {
    const folder = `/proc/${String(pid)}`;
    const text = (file: string): string => readFileSync(join(folder, file), 'utf8');
    const figure = (file: string, line: RegExp): number =>
        Number(line.exec(text(file))?.groups?.many);
    const threads = readdirSync(join(folder, 'task'));
    const spent = text('stat')
        .replace(/^.*\) /su, '')
        .split(' ');
    return {
        bytes: figure('io', /^wchar: (?<many>\d+)$/mu),
        ticks: spent.slice(11, 15).reduce((sum, one) => sum + Number(one), 0),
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
        BUN_OPTIONS: `--preload ${counting}`,
        PATH: '/usr/bin:/bin',
        SPWN_MACHINES_HYPERVISOR: 'tart',
        SPWN_PROOF_COUNTS: counts,
    });
    if (!(await soon(async () => await holding(place, engine)))) {
        throw new Error('the engine did not answer');
    }
    const window = state === 'page-one-machine' ? windowOf(place, []) : undefined;
    if (state !== 'closed-no-machine') {
        await started(place);
        const first = Date.now() + 90_000;
        while (!sampled(runs) && Date.now() < first) {
            await Bun.sleep(100);
        }
    }
    await Bun.sleep(8000);
    const starts = launched(runs).length;
    const before = [await tallied(engine.pid, counts), said(engine.pid)] as const;
    await Bun.sleep(60_000);
    const after = [said(engine.pid), await tallied(engine.pid, counts)] as const;
    const programs = launched(runs).length - starts;
    window?.close();
    await engine.stdin.end();
    await engine.exited;
    return {
        counted: less(after[1], before[0]),
        handed: after[0].bytes - before[1].bytes,
        launched: programs,
        processor: (after[0].ticks - before[1].ticks) / 100,
        woken: wokenSince(before[1], after[0]),
    };
}
