import { bind, bindFollow, bindPlan } from '../../../../kernel/call/call.ts';
import type { Handler, Plan } from '../../../../kernel/call/call.ts';
import { isPanic } from '../../../../kernel/call/panic.ts';
import { app } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { FailureError, held as heldBy, refused } from '../../../../kernel/failure/failure.ts';
import { unexpected } from '../../../../kernel/failure/mode.ts';
import { beatOf, jobFailed } from '../../contract/beat.ts';
import type { Beat } from '../../contract/beat.ts';
import {
    doctorOf,
    logsOf,
    machineKept,
    machinesUnread,
    quitOf,
    restartOf,
} from '../../contract/life.ts';
import type { Quit, Restart } from '../../contract/life.ts';
import { busy } from '../../contract/status.ts';
import type { Closed } from './closed.ts';
import { doctor } from './doctor.ts';
import type { Broken, Left, Preparing } from './doctor.ts';
import { asksFirst, written } from './ending.ts';
import type { Log } from './gateway/log.ts';
import type { Process } from './gateway/process.ts';
import { logs } from './logs.ts';
import { cutsNone, idle, renewed, renews } from './renewing.ts';
import type { Damaged } from './unread.ts';

// value: the machines as the calls of the engine's life ask them: their names, the id of the one a word names, and one
// stopped, its disk kept, answering whether it ran; what an interrupted build or update of an image left; why what runs
// them cannot; why no paired device is let in; and the records of the memory that cannot be read.
export type Machines = {
    readonly broken?: Broken;
    readonly closed?: Closed;
    readonly damaged?: Damaged;
    readonly left?: Left;
    readonly locate: (context: Context, machine: string) => Promise<string>;
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly preparing?: Preparing;
    readonly stop: (context: Context, machine: string) => Promise<boolean>;
};

// value: one job as the engine holds it: named after the part that gives it, and run for the machine of that name;
// `applies` says whether its part is active on that machine now, none saying it always is; `every` is the seconds at
// least between two of its runs on one machine, never less than a beat; `acts`, the seconds at most of one that acts.
export type Job = {
    readonly acts?: { readonly bound: number };
    readonly applies?: (context: Context, machine: string) => Promise<boolean>;
    readonly every: number;
    readonly name: string;
    readonly run: (context: Context, machine: string, at: Date) => Promise<void>;
};

// value: what the calls of the engine's life are composed on: the process, its log, the machines, the jobs, the clock
// and the pid of the process that composed the engine.
type Life = {
    readonly extensions?: readonly string[];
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

function sofar(ran: readonly string[], unasked: readonly string[]): string {
    return [
        ...(ran.length === 0 ? [] : [`already stopped: ${ran.join(', ')}`]),
        ...(unasked.length === 0 ? [] : [`not asked: ${unasked.join(', ')}`]),
    ].join('; ');
}

// value: why a stop ended the quit: the machine kept when it was refused, the failure it declares, and for any other
// error one that can name the machines already stopped; the words of a slip of the code are never said.
function unstopped(name: string, error: unknown): FailureError {
    if (error instanceof FailureError && error.mode.type === refused) {
        return machineKept.of(name);
    }
    return heldBy(error) ?? (isPanic(error) ? unexpected.of('') : unexpected.because('', error));
}

// invariant: asked to stop the machines, the quit lists them, and each one that runs is stopped first, its disk kept:
// machines that cannot be listed, or one that cannot be stopped, refuse the quit, so Spwn stays open; one whose stop is
// refused is said as kept. The quit is off from there, so no other is stopped for it: the failure names the ones
// already stopped, which stay so, and the ones never asked. The process is asked to end once the call answered.
async function stopped(context: Context, life: Life): Promise<readonly string[]> {
    let names: readonly string[];
    try {
        names = await life.machines.names(context);
    } catch (error) {
        throw machinesUnread.because('machines', error);
    }
    const ran: string[] = [];
    const sorted = names.toSorted();
    for (const [at, name] of sorted.entries()) {
        try {
            if (await life.machines.stop(context, name)) {
                ran.push(name);
            }
        } catch (error) {
            if (heldBy(error) === undefined && ran.length === 0) {
                throw error;
            }
            throw unstopped(name, error).adding(sofar(ran, sorted.slice(at + 1)));
        }
    }
    return ran;
}

// invariant: an end the engine held open does not keep, another end asked before it, refuses the call that asked it
// `engine.busy`, so it never answers what it did not do.
function ended(life: Life, again: boolean, anew = false): void {
    if (life.process.end?.(again, anew) === false) {
        throw busy.of(
            `${again ? 'starting again' : 'closing Spwn'}: the engine already ends on a call asked before it`,
        );
    }
}

// value: what a quit says when the app that holds the engine starts it again: the app is what closes Spwn.
const comingBack = `the app that runs this engine starts it again within seconds: to close ${app}, quit the app itself`;

// invariant: a plain quit lists no machine, so it closes even when the program that runs them does not answer.
async function quit(
    context: Context,
    input: { readonly 'stop-machines': string },
    life: Life,
): Promise<Quit> {
    const machines = input['stop-machines'] === '' ? [] : await stopped(context, life);
    ended(life, false);
    return {
        ...(life.process.comesBack?.() === true ? { again: comingBack } : {}),
        stopped: machines,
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
            ...(life.process.comesBack?.() === true ? [comingBack] : []),
        ],
        life,
    );
}

async function restart(context: Context, life: Life): Promise<Restart> {
    const anew = await renewed(context, life.process);
    if (anew) {
        idle(life.process);
    }
    ended(life, true, anew);
    return { ...(anew ? { again: renews } : {}), pid: life.pid };
}

// invariant: the plan of a restart is the restart said in its order, with the one file it writes, the log of the
// engine, where it says it restarts and opens again; nothing is ended to say it.
async function restartPlan(context: Context, life: Life): Promise<Plan> {
    const anew = await renewed(context, life.process);
    return written(
        [
            'take no new call, and wait for every call already taken to answer',
            'end every watch',
            'release the socket and the lock',
            anew
                ? renews
                : 'start the engine again in the same process, so the app that holds it never sees it end',
            'answer again on the same socket, the machines that run still running',
        ],
        life,
    );
}

// invariant: one beat reads the clock once and tells every job the same time, in the order the parts were listed. A
// job whose part is not active on the machine, off or not applying there, is not run and not named; the call runs every
// other, due or not, as a proof asks it. A job that fails stops no other: the beat fails after all of them ran, in the
// words of the first that failed.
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
        try {
            if (job.applies !== undefined && !(await job.applies(context, machine))) {
                continue;
            }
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
        readonly logSources?: readonly string[];
        readonly pid: number;
        readonly process?: Process | undefined;
    },
    held: {
        readonly extensions?: readonly string[];
        readonly jobs: readonly Job[];
        readonly machines: Machines;
    },
): readonly Handler[] {
    const life: Life = {
        ...held,
        extensions: world.logSources ?? held.extensions ?? [],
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
        ),
        cutsNone(
            asksFirst(
                bindPlan(
                    restartOf,
                    async (context) => await restart(context, life),
                    async (context) => await restartPlan(context, life),
                ),
                life,
            ),
            life.process,
        ),
        bind(
            doctorOf,
            async (context, input) =>
                await doctor(context, input, { ...life.machines, process: life.process }),
        ),
        bindFollow(logsOf, async (context, input, each) => {
            await logs(context, input, each, life);
        }),
    ];
}
