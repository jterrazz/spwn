import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import {
    failed,
    interrupted,
    noProgram,
    rootKept,
    rootUnsupervised,
} from '../../../contract/errors.ts';
import type { Kernel, Signal } from '../../../contract/kernel.ts';
import type { Runner } from '../../../contract/local.ts';
import type { Admin, Guard, Pipes, Reader, Writer } from '../../../contract/root.ts';
import { Runner as Programs } from '../runner.ts';
import { guardOf } from './guard.ts';
import { authorized, program, question, rootPath, sound, supervised } from './steps.ts';
import { answered, commandOf, fromWire, Lines, request } from './wire.ts';
import type { Answer, Request } from './wire.ts';

// value: a signal as Go names it in what it says.
const spoken: Readonly<Record<Signal, string>> = {
    SIGHUP: 'hangup',
    SIGINT: 'interrupt',
    SIGTERM: 'terminated',
};

// value: what the child answers a step it will not run under a guard whose bytes are not the build's.
const unguarded =
    'the guard of the steps is not the one this program was built with, so no step runs as root';

// value: the exit of a sudo whose guard was killed before its end: 128 plus SIGKILL.
const killedGuard = 137;

// value: what the child of one plan runs over: its context, the programs of the computer, and the guard of its steps.
export type Served = {
    readonly context: Context;
    readonly guard: Guard;
    readonly programs: Runner;
};

// invariant: whatever ticket of sudo the user holds on this computer is given back; a computer with no sudo holds
// none. It is asked whatever ended the context it was asked in.
export async function forget(programs: Runner): Promise<void> {
    let exit: number;
    try {
        ({ exit } = await programs.run(background(), { args: ['-k'], program }));
    } catch (error) {
        if (held(error)?.mode.code === noProgram.code) {
            return;
        }
        throw rootKept.because(program, error);
    }
    if (exit !== 0) {
        throw rootKept.of(program);
    }
}

// invariant: a step runs only when it is one of the plan's, word for word and with the same input, its program resolved from the root, and the
// guard's bytes are the build's, read again right before its sudo; a sudo that ended 137 had its guard killed, and is
// answered as unsupervised, its processes perhaps left as root.
async function step(
    served: Served,
    plan: readonly Admin[],
    { input, run = [] }: Request,
): Promise<Answer> {
    const asked = commandOf({ input, run });
    if (run.length === 0 || !authorized(plan, asked)) {
        return { refused: true };
    }
    try {
        const found = await served.guard.resolved({ ...asked, env: [rootPath] });
        if (!(await served.guard.checked())) {
            return { error: unguarded };
        }
        const ran = await served.programs.run(served.context, {
            args: supervised(served.guard.path, found, asked),
            ...(asked.input === undefined ? {} : { input: asked.input }),
            program,
        });
        return {
            errors: ran.errors,
            exit: ran.exit,
            output: ran.output,
            ...(ran.exit === killedGuard ? { unsupervised: true } : {}),
        };
    } catch (error) {
        if (held(error)?.mode.code === rootUnsupervised.code) {
            return { exit: killedGuard, unsupervised: true };
        }
        return { error: error instanceof Error ? error.message : String(error) };
    }
}

function soundly(plan: readonly Admin[]): boolean {
    try {
        sound(plan);
        return true;
    } catch {
        return false;
    }
}

// value: the end of what the child reads, as it is told while a step runs: the engine gone.
type Lined = { readonly answers: Writer; readonly hungUp: () => void; readonly reads: Lines };

// invariant: while a step runs, the next line is read beside it: the input ending then is the engine gone, which
// interrupts the plan as a hang-up does; a line that comes is kept for when the step is answered.
async function ranSteps(served: Served, plan: readonly Admin[], lined: Lined): Promise<void> {
    let next = await lined.reads.next();
    while (next !== undefined) {
        const running = step(served, plan, request(next));
        const following = lined.reads.next();
        const first = await Promise.race([
            running.then((answer) => ({ answer })),
            following.then((line) => ({ line })),
        ]);
        if ('line' in first && first.line === undefined) {
            lined.hungUp();
            await running;
            return;
        }
        await answered(lined.answers, await running);
        next = await following;
    }
}

// invariant: the child reads the plan's admin steps first, refuses the plan before any question when the guard's bytes
// are not the build's, and asks for the rights once with `sudo -A -v`, its question
// built here from the steps it will run and the guard they run under; then it runs one admin step a line behind
// `sudo -n --` and the guard, and only one of those steps, word for word, until what it reads ends.
async function servedPlan(served: Served, pipes: Pipes, hungUp: () => void): Promise<void> {
    const reads = new Lines(pipes.input);
    const first = await reads.next();
    if (first === undefined) {
        throw new Error('EOF');
    }
    const asked = request(first);
    const plan = fromWire(asked.steps ?? []);
    const askpass = asked.askpass ?? '';
    if (!soundly(plan) || askpass === '' || plan.length === 0 || !(await served.guard.checked())) {
        await answered(pipes.output, { refused: true });
        return;
    }
    let given = false;
    try {
        const ran = await served.programs.run(served.context, {
            args: ['-A', '-p', question(plan, served.guard.path), '-v'],
            env: [`SUDO_ASKPASS=${askpass}`],
            program,
        });
        given = ran.exit === 0;
    } catch {
        given = false;
    }
    if (!given) {
        await answered(pipes.output, { refused: true });
        return;
    }
    await answered(pipes.output, {});
    await ranSteps(served, plan, { answers: pipes.output, hungUp, reads });
}

// invariant: the child of one plan, the only process that holds sudo's ticket, gives the ticket back with `sudo -k`
// however it ends: at the end of what it reads, on a refusal, and on a failure.
export async function serve(served: Served, pipes: Pipes, hungUp: () => void): Promise<void> {
    let failure: unknown;
    let failing = false;
    try {
        await servedPlan(served, pipes, hungUp);
    } catch (error) {
        failure = error;
        failing = true;
    }
    try {
        await forget(served.programs);
    } catch (error) {
        throw failing ? rootKept.because(program, failure) : error;
    }
    if (failing) {
        throw failure;
    }
}

// value: the programs a child runs, the end of every run still going, which settles once each has answered or failed,
// and whether a run ended with its guard killed, so that a sweep of the step it ran is unproved.
function tracked(programs: Runner): {
    readonly programs: Runner;
    readonly settled: () => Promise<void>;
    readonly unswept: () => boolean;
} {
    const running = new Set<Promise<void>>();
    let unswept = false;
    return {
        programs: {
            run: async (context, command) => {
                const { promise, resolve } = Promise.withResolvers<undefined>();
                running.add(promise);
                try {
                    return await programs.run(context, command);
                } catch (error) {
                    unswept ||= held(error)?.mode.code === rootUnsupervised.code;
                    throw error;
                } finally {
                    running.delete(promise);
                    resolve(undefined);
                }
            },
        },
        settled: async () => {
            await Promise.all(running);
        },
        unswept: () => unswept,
    };
}

// invariant: a signal that ends the child, or its input ending while a step runs, gives the ticket back before it
// ends, as its end does; what it was running is ended with the context it was run in, and waited for before the ticket
// is given back and the child exits. A step whose guard was killed before it ended is said with the interrupt.
export async function childProcess(
    served: Served,
    pipes: Pipes,
    signals: Promise<Signal> | undefined,
): Promise<void> {
    const [inner, cancel] = withCancel(served.context);
    const { programs, settled, unswept } = tracked(served.programs);
    const hangUp = Promise.withResolvers<Signal>();
    const serving = (async (): Promise<undefined | { readonly error: unknown }> => {
        try {
            await serve({ context: inner, guard: served.guard, programs }, pipes, () => {
                hangUp.resolve('SIGHUP');
            });
            return undefined;
        } catch (error) {
            return { error };
        }
    })();
    try {
        const first = await Promise.race([
            serving,
            hangUp.promise,
            ...(signals === undefined ? [] : [signals]),
        ]);
        if (typeof first === 'string') {
            cancel();
            await settled();
            const left = unswept() ? rootUnsupervised.of(program) : undefined;
            try {
                await forget(programs);
            } catch (error) {
                throw interrupted.because(spoken[first], left ?? error);
            }
            throw left === undefined
                ? interrupted.of(spoken[first])
                : interrupted.because(spoken[first], left);
        }
        if (first !== undefined) {
            throw first.error;
        }
    } finally {
        cancel();
    }
}

// value: the process `internal root-plan` of this computer: the child of one plan, reading the engine on its input and
// answering on its output, the programs of the computer run over the kernel in its own session, so that every sudo it
// runs is served by the one ticket the owner's answer gave, each step under the guard beside this program; ended by an
// interrupt, a termination, the hang-up of what started it or its input ending mid-step, each of which gives the
// rights back before it ends.
export async function rootPlan(kernel: Kernel, digest: string): Promise<void> {
    const standard = kernel.self.standard();
    const { promise, resolve } = Promise.withResolvers<Signal>();
    const unsignalled = kernel.self.signalled(['SIGINT', 'SIGTERM', 'SIGHUP'], resolve);
    try {
        const output: Writer = {
            close: async () => {
                await Promise.resolve();
            },
            write: async (bytes) => {
                const told = await standard.write(bytes);
                if ('errno' in told) {
                    throw failed.because('the answer of the plan', kernel.named(told.errno));
                }
            },
        };
        const input: Reader = { read: standard.read };
        const served = {
            context: background(),
            guard: await guardOf(kernel, digest),
            programs: new Programs(kernel, 'shared'),
        };
        await childProcess(served, { input, output }, promise);
    } finally {
        unsignalled();
    }
}
