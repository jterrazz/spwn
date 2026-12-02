import { join } from 'node:path';

import type { Door, Kernel } from './ground.ts';
import type { LifeStep, Program, Sent, Target } from './lives.ts';
import { ended, forked, heard, patience, spawnOf, waited, wrote } from './streams.ts';
import type { Child, Within } from './streams.ts';

type Listener = Extract<Awaited<ReturnType<Kernel['listen']>>, { value: unknown }>['value'];

// value: what a sequence of processes and sockets said: every answer, made comparable, and the state after them: the
// names in the run's folder, then how each child still there ends once it is let go.
export interface Lives {
    readonly answers: readonly string[];
    readonly after: readonly string[];
}

// value: a kernel a sequence runs on: its door, the folder of the run and its descriptor, and the numbers of this
// process, its group and its session, which the door says at the start.
export interface Living {
    readonly door: Door;
    readonly held: number;
    readonly kernel: Kernel;
    readonly patience?: number;
    readonly root: string;
}

// value: what a run holds: the children it started and the listeners it was answered, by rank; the children whose
// input it ended, sent a signal that ends them, or waited for, and those that are a pair of sleeps.
interface Run extends Living {
    readonly children: Child[];
    readonly ended: Set<number>;
    readonly listeners: Listener[];
    readonly own: { readonly pgid: number; readonly pid: number; readonly sid: number };
    readonly pairs: Set<number>;
    readonly patience: number;
    readonly signalled: Set<number>;
    readonly waited: Set<number>;
}

function within(run: Run): Within {
    return { clock: run.kernel.clock, ms: run.patience };
}

// value: a number the kernel answered, said as the process it names: a child by its rank, or the group or session of
// this process, so that two kernels whose numbers differ say the same.
function labelled(run: Run, number: number, own: 'pgid' | 'sid'): string {
    const child = run.children.findIndex((each) => each.pid === number);
    if (child !== -1) {
        return `child ${String(child)}`;
    }
    if (number === run.own[own]) {
        return own === 'pgid' ? 'my group' : 'my session';
    }
    return number === run.own.pid ? 'me' : 'another';
}

function numberOf(run: Run, target: Target): number | undefined {
    if ('of' in target) {
        return { first: 1, me: run.own.pid, mine: -run.own.pgid }[target.of];
    }
    const child = run.children[target.child];
    if (child === undefined) {
        return undefined;
    }
    return target.group ? -child.pid : child.pid;
}

function refused(run: Run, told: { readonly errno: number }): string {
    return `errno ${run.kernel.named(told.errno)}`;
}

async function onChild(
    run: Run,
    step: Extract<LifeStep, { readonly child: number }>,
): Promise<string> {
    const child = run.children[step.child];
    if (child === undefined) {
        return `no child ${String(step.child)}`;
    }
    switch (step.verb) {
        case 'close': {
            await child.close();
            return 'let go of its output';
        }
        case 'end': {
            run.ended.add(step.child);
            return await ended(child);
        }
        case 'wait': {
            run.waited.add(step.child);
            return await waited(child, within(run));
        }
        case 'write': {
            const told = await wrote(child, step.text, within(run));
            return typeof told === 'string' ? told : refused(run, told);
        }
    }
}

async function killed(run: Run, target: Target, signal: Sent): Promise<string> {
    const number = numberOf(run, target);
    if (number === undefined) {
        return 'no such child';
    }
    const told = await run.kernel.kill(number, signal);
    if ('errno' in told) {
        return refused(run, told);
    }
    if (signal !== 0 && 'child' in target) {
        run.signalled.add(target.child);
    }
    return 'sent';
}

async function asked(run: Run, verb: 'getpgid' | 'getsid', target: Target): Promise<string> {
    const number = numberOf(run, target);
    if (number === undefined) {
        return 'no such child';
    }
    const told = await run.door[verb](number);
    return 'errno' in told
        ? refused(run, told)
        : labelled(run, told.value, verb === 'getpgid' ? 'pgid' : 'sid');
}

async function spawned(run: Run, program: Program, session: boolean): Promise<string> {
    const told = await run.kernel.spawn(spawnOf(run.root, program, session));
    if ('errno' in told) {
        return refused(run, told);
    }
    if (program === 'laid') {
        return `started, then ${await waited(told.value, within(run))}`;
    }
    run.children.push(told.value);
    const rank = run.children.length - 1;
    if (program !== 'pair') {
        return `child ${String(rank)}`;
    }
    run.pairs.add(rank);
    return `child ${String(rank)}, heard ${await heard(told.value, forked, within(run))}`;
}

async function listened(run: Run, step: Extract<LifeStep, { verb: 'listen' }>): Promise<string> {
    const told = await run.kernel.listen(run.held, step.name, step.mode);
    if ('errno' in told) {
        return refused(run, told);
    }
    run.listeners.push(told.value);
    if (step.handed) {
        run.kernel.self.releaseAtExit({ listener: told.value });
    }
    return `listener ${String(run.listeners.length - 1)}`;
}

async function dialledAt(run: Run, name: string): Promise<string> {
    const told = await run.kernel.dial(join(run.root, name));
    if ('errno' in told) {
        return refused(run, told);
    }
    told.value.end();
    return 'dialled';
}

function exited(run: Run): string {
    try {
        return run.kernel.self.exit(0);
    } catch {
        return 'ended the process';
    }
}

async function answered(run: Run, step: LifeStep): Promise<string> {
    switch (step.verb) {
        case 'close':
        case 'end':
        case 'wait':
        case 'write': {
            return await onChild(run, step);
        }
        case 'dial': {
            return await dialledAt(run, step.name);
        }
        case 'exit': {
            return exited(run);
        }
        case 'getpgid':
        case 'getsid': {
            return await asked(run, step.verb, step.target);
        }
        case 'kill': {
            return await killed(run, step.target, step.signal);
        }
        case 'listen': {
            return await listened(run, step);
        }
        case 'spawn': {
            return await spawned(run, step.program, step.session);
        }
        case 'stop': {
            const listener = run.listeners[step.listener];
            listener?.stop();
            return listener === undefined ? 'no such listener' : 'stopped';
        }
    }
}

// value: the names in the run's folder, each with its kind and mode, as the kernel says them.
async function namesOf(run: Run): Promise<readonly string[]> {
    const names = await run.kernel.boot.readdir(run.root);
    if ('errno' in names) {
        return [refused(run, names)];
    }
    const lines: string[] = [];
    for (const name of names.value.toSorted()) {
        const stat = await run.kernel.boot.lstat(join(run.root, name));
        lines.push(
            'errno' in stat
                ? `${name}: ${refused(run, stat)}`
                : `${name}: ${stat.value.kind} ${(stat.value.mode % 0o1000).toString(8)}`,
        );
    }
    return lines;
}

// invariant: every child is let go at the end and its end said: one whose input is open has it ended, a pair of sleeps
// still running has its group sent SIGKILL, then each is waited for; a child already waited for is said gone. Every
// listener is let go after the names are read.
async function letGo(run: Run): Promise<readonly string[]> {
    const lines: string[] = [];
    for (const [rank, child] of run.children.entries()) {
        if (run.waited.has(rank)) {
            lines.push(`child ${String(rank)}: gone`);
            continue;
        }
        if (run.pairs.has(rank) && !run.signalled.has(rank)) {
            await run.kernel.kill(-child.pid, 'SIGKILL');
        } else if (!run.ended.has(rank) && !run.signalled.has(rank)) {
            await ended(child);
        }
        lines.push(`child ${String(rank)}: ${await waited(child, within(run))}`);
    }
    for (const listener of run.listeners) {
        listener.stop();
    }
    return lines;
}

// value: a sequence of processes and sockets run on a kernel whose door is loaded, in the run's folder: every answer,
// and the state after.
export async function lived(living: Living, steps: readonly LifeStep[]): Promise<Lives> {
    const { pid } = living.kernel.self;
    const [pgid, sid] = await Promise.all([living.door.getpgid(pid), living.door.getsid(pid)]);
    if ('errno' in pgid || 'errno' in sid) {
        throw new Error('this process has no group or no session the door can say');
    }
    const run: Run = {
        ...living,
        children: [],
        ended: new Set(),
        listeners: [],
        own: { pgid: pgid.value, pid, sid: sid.value },
        pairs: new Set(),
        patience: living.patience ?? patience,
        signalled: new Set(),
        waited: new Set(),
    };
    const answers: string[] = [];
    for (const step of steps) {
        answers.push(await answered(run, step));
    }
    const names = await namesOf(run);
    return { after: [...names, ...(await letGo(run))], answers };
}

// value: where two runs of one sequence first part: the step and both answers, or the state after; nothing when they
// agree.
export function partedLives(
    real: Lives,
    emulated: Lives,
    steps: readonly LifeStep[],
): string | undefined {
    for (const [at, answer] of real.answers.entries()) {
        if (emulated.answers[at] !== answer) {
            return `step ${String(at + 1)} ${JSON.stringify(steps[at])}: the real kernel answered ${answer}, the emulated one ${String(emulated.answers[at])}`;
        }
    }
    const after = real.after.join('\n');
    const other = emulated.after.join('\n');
    return after === other
        ? undefined
        : `the state after: the real kernel holds\n${after}\nthe emulated one\n${other}`;
}
