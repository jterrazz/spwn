import { bind, bindFollow, bindPlan, isPlanning } from '../../../../kernel/call/call.ts';
import type { Handler, Plan } from '../../../../kernel/call/call.ts';
import { isGiven, needed } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { FailureError, refused } from '../../../../kernel/failure/failure.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import { beatOf, jobFailed } from '../../contract/beat.ts';
import type { Beat } from '../../contract/beat.ts';
import {
    badLines,
    badSince,
    doctorOf,
    logsOf,
    logsUnread,
    machineKept,
    machinesUnread,
    quitOf,
    restartOf,
} from '../../contract/life.ts';
import type { Line, Logs, Quit, Restart } from '../../contract/life.ts';
import { busy } from '../../contract/status.ts';
import { doctor } from './doctor.ts';
import type { Log } from './gateway/log.ts';
import type { Process } from './gateway/process.ts';

// value: the machines as the calls of the engine's life ask them: their names, the id of the one a word names, and one
// stopped, its disk kept, answering whether it ran.
export type Machines = {
    readonly locate: (context: Context, machine: string) => Promise<string>;
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly stop: (context: Context, machine: string) => Promise<boolean>;
};

// value: one job as the engine holds it: named after the part that gives it, and run for the machine of that name;
// `applies` says whether its part is active on that machine now, none saying it always is; `every` is the seconds at
// least between two of its runs on one machine that the engine's clock keeps, 60 when it says none.
export type Job = {
    readonly applies?: (context: Context, machine: string) => Promise<boolean>;
    readonly every?: number;
    readonly name: string;
    readonly run: (context: Context, machine: string, at: Date) => Promise<void>;
};

// value: what the calls of the engine's life are composed on: the process, its log, the machines, the jobs, the clock
// and the pid of the process that composed the engine.
type Life = {
    readonly clock: { readonly now: () => Date };
    readonly jobs: readonly Job[];
    readonly log: Log;
    readonly machines: Machines;
    readonly pid: number;
    readonly process: Process;
};

// value: the process of a program composed with none: no engine answers, and none is held open.
const unheld: Process = { answers: () => false };

// value: a log with no line, read by a program composed with none.
const unwritten: Log = {
    file: () => '',
    read: async (_context, _follow, each) => {
        each([]);
        await Promise.resolve();
    },
};

// invariant: asked to stop the machines, the quit lists them, and each one that runs is stopped first, its disk kept:
// machines that cannot be listed, or one that cannot be stopped, refuse the quit, so Spwn stays open; one whose stop is
// refused is said as kept. The process is asked to end once the call answered.
async function stopped(context: Context, life: Life): Promise<readonly string[]> {
    let names: readonly string[];
    try {
        names = await life.machines.names(context);
    } catch (error) {
        throw machinesUnread.because('machines', error);
    }
    const ran: string[] = [];
    for (const name of names.toSorted()) {
        try {
            if (await life.machines.stop(context, name)) {
                ran.push(name);
            }
        } catch (error) {
            if (error instanceof FailureError && error.mode.type === refused) {
                throw machineKept.of(name);
            }
            throw error;
        }
    }
    return ran;
}

// invariant: an end the engine held open does not keep, another end asked before it, refuses the call that asked it
// `engine.busy`, so it never answers what it did not do.
function ended(life: Life, again: boolean): void {
    if (life.process.end?.(again) === false) {
        throw busy.of(
            `${again ? 'engine.restart' : 'engine.quit'}: the engine already ends on a call asked before it`,
        );
    }
}

// invariant: a plain quit lists no machine, so it closes even when the program that runs them does not answer.
async function quit(
    context: Context,
    input: { readonly 'stop-machines': string },
    life: Life,
): Promise<Quit> {
    const machines = input['stop-machines'] === '' ? [] : await stopped(context, life);
    ended(life, false);
    return { stopped: machines };
}

// value: the sentence of an end that cancels the operations that run, naming each; empty when none runs.
function cancelling(life: Life): string {
    const running = life.process.running?.() ?? [];
    return running.length === 0
        ? ''
        : `cancel the operations that run now, each told it was interrupted: ${running.join(', ')}`;
}

// invariant: the plan of an end names the operations it cancels first, when any runs.
function written(steps: readonly string[], life: Life): Plan {
    const file = life.log.file();
    const cancels = cancelling(life);
    return {
        steps: cancels === '' ? steps : [cancels, ...steps],
        writes: file === '' ? [] : [file],
    };
}

// invariant: an end asked while operations run asks its word first, a restart too, which asks none otherwise, and its
// question names each operation it cancels; confirmed, it ends as asked, and the engine cancels them (plan amendments
// 162, "quitting asks first", and 170).
function asksFirst(handler: Handler, life: Life, ending: string): Handler {
    const named = (context: Context): string => (isPlanning(context) ? '' : cancelling(life));
    return {
        invoke: async (context, raw, each) => {
            const cancels = named(context);
            try {
                if (cancels !== '' && !isGiven(context) && !handler.meta().confirms) {
                    throw needed.of(ending);
                }
                return await handler.invoke(context, raw, each);
            } catch (error) {
                const failure = from(error);
                throw cancels !== '' && failure.mode.code === needed.code
                    ? needed.of(`${failure.subject}; ${cancels}`)
                    : error;
            }
        },
        meta: () => handler.meta(),
    };
}

// invariant: the plan of a quit is the quit said in its order, the machines stopped first only when it is asked to,
// with the one file it writes, the log of the engine; nothing is stopped or ended to say it.
function quitPlan(input: { readonly 'stop-machines': string }, life: Life): Plan {
    const machines =
        input['stop-machines'] === ''
            ? 'leave every machine as it is: the ones that run keep running'
            : 'stop each machine that runs, its disk kept; one that refuses to stop refuses the quit, and Spwn stays open';
    return written(
        [
            machines,
            'take no new call, and wait for every call already taken to answer',
            'end every watch',
            'release the socket and the lock, and end the engine',
        ],
        life,
    );
}

function restart(life: Life): Restart {
    ended(life, true);
    return { pid: life.pid };
}

// invariant: the plan of a restart is the restart said in its order, with the one file it writes, the log of the
// engine, where it says it restarts and opens again; nothing is ended to say it.
function restartPlan(life: Life): Plan {
    return written(
        [
            'take no new call, and wait for every call already taken to answer',
            'end every watch',
            'release the socket and the lock',
            'start the engine again in the same process, so the app that holds it never sees it end',
            'answer again on the same socket, the machines that run still running',
        ],
        life,
    );
}

// value: how many lines are read when none is said.
const lastLines = 50;

const span = /^(?<count>[1-9][0-9]*)(?<unit>[mhd])$/u;

const units: Readonly<Record<string, number>> = { d: 86_400_000, h: 3_600_000, m: 60_000 };

function counted(lines: string): number {
    if (lines === '') {
        return lastLines;
    }
    const count = /^\+?[0-9]+$/u.test(lines) ? Number(lines) : Number.NaN;
    if (!Number.isSafeInteger(count)) {
        throw badLines.of(lines);
    }
    return count;
}

function sinceOf(since: string, now: Date): number | undefined {
    if (since === '') {
        return undefined;
    }
    const parts = span.exec(since)?.groups;
    if (parts === undefined) {
        throw badSince.of(since);
    }
    return now.getTime() - Number(parts.count) * (units[parts.unit ?? ''] ?? 0);
}

// invariant: the lines are the last ones the engine wrote, oldest first: filtered by the part that wrote them, then by
// how far back from the clock, then cut to the number asked from the end. While it follows, each line written after is
// answered as it comes, under the same filters, and no count cuts it.
async function logs(
    context: Context,
    input: {
        readonly extension: string;
        readonly follow: string;
        readonly lines: string;
        readonly since: string;
    },
    each: (logs: Logs) => void,
    life: Life,
): Promise<void> {
    const count = counted(input.lines);
    const since = sinceOf(input.since, life.clock.now());
    const shownOf = (lines: readonly Line[]): readonly Line[] =>
        lines.filter((line) => {
            if (input.extension !== '' && line.from !== input.extension) {
                return false;
            }
            const at = Date.parse(line.at);
            return since === undefined || (!Number.isNaN(at) && at >= since);
        });
    let first = true;
    try {
        await life.log.read(context, input.follow !== '', (lines) => {
            const shown = shownOf(lines);
            if (first) {
                first = false;
                each({ lines: count > 0 && shown.length > count ? shown.slice(-count) : shown });
                return;
            }
            if (shown.length > 0) {
                each({ lines: shown });
            }
        });
    } catch (error) {
        throw logsUnread.of(from(error).subject);
    }
}

// invariant: one beat reads the clock once and tells every job the same time, in the order the parts were listed. A
// job whose part is not active on the machine, off or not applying there, is not run and not named (plan amendments
// 158 and 159); the call runs every other, due or not, as a proof asks it. A job that fails stops no other: the beat
// fails after all of them ran, in the words of the first that failed.
async function beat(
    context: Context,
    input: { readonly machine: string },
    life: Life,
): Promise<Beat> {
    const machine = await life.machines.locate(context, input.machine);
    const at = life.clock.now();
    const jobs: string[] = [];
    let failed: FailureError | undefined;
    for (const job of life.jobs) {
        if (job.applies !== undefined && !(await job.applies(context, machine))) {
            continue;
        }
        try {
            await job.run(context, machine, at);
        } catch (error) {
            failed ??= jobFailed.because(job.name, error);
        }
        jobs.push(job.name);
    }
    if (failed !== undefined) {
        throw failed;
    }
    return { machine, jobs };
}

// value: the calls of the engine's own life: the beat of the jobs, the quit and the restart, which ask the process to
// end, the doctor, and the log read and followed. With no process handed, no engine is held open; with no log, it
// holds no line and names no file.
export function lifeCalls(
    world: {
        readonly clock: { readonly now: () => Date };
        readonly log?: Log | undefined;
        readonly pid: number;
        readonly process?: Process | undefined;
    },
    held: { readonly jobs: readonly Job[]; readonly machines: Machines },
): readonly Handler[] {
    const life: Life = {
        ...held,
        clock: world.clock,
        log: world.log ?? unwritten,
        pid: world.pid,
        process: world.process ?? unheld,
    };
    return [
        bind(beatOf, async (context, input) => await beat(context, input, life)),
        asksFirst(
            bindPlan(
                quitOf,
                async (context, input) => await quit(context, input, life),
                async (_context, input) => await Promise.resolve(quitPlan(input, life)),
            ),
            life,
            'Spwn closes',
        ),
        asksFirst(
            bindPlan(
                restartOf,
                async () => await Promise.resolve(restart(life)),
                async () => await Promise.resolve(restartPlan(life)),
            ),
            life,
            'Spwn starts again in the same process, and the machines that run keep running',
        ),
        bind(
            doctorOf,
            async (context, input) =>
                await doctor(context, input, { names: life.machines.names, process: life.process }),
        ),
        bindFollow(logsOf, async (context, input, each) => {
            await logs(context, input, each, life);
        }),
    ];
}
