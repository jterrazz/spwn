import { createHash } from 'node:crypto';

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
import { resolved } from '../resolved.ts';
import { Runner as Programs } from '../runner.ts';
import { authorized, guardIn, program, question, rootPath, sound, supervised } from './steps.ts';
import { answered, fromWire, Lines, request } from './wire.ts';
import type { Answer } from './wire.ts';

// value: a signal as Go names it in what it says.
const spoken: Readonly<Record<Signal, string>> = {
    SIGHUP: 'hangup',
    SIGINT: 'interrupt',
    SIGTERM: 'terminated',
};

// value: what a guard said, told back to the engine as the step's answer when the step could not run under it.
const unguarded = 'the guard of the steps is not the one this program was built with, so no step runs as root';

// value: the exit of a sudo whose guard was killed before its end: 128 plus SIGKILL.
const killedGuard = 137;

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

type Served = {
    readonly context: Context;
    readonly guard: Guard;
    readonly programs: Runner;
    readonly steps: readonly Admin[];
};

// invariant: a step runs only when it is one of the plan's, word for word, its program resolved from the root, and the
// guard's bytes are the build's, read again right before its sudo; a sudo that ended 137 had its guard killed, and is
// answered as unsupervised, its processes perhaps left as root.
async function step(served: Served, words: readonly string[]): Promise<Answer> {
    const [named, ...args] = words;
    if (named === undefined) {
        return { refused: true };
    }
    const command = { args, program: named };
    if (!authorized(served.steps, command)) {
        return { refused: true };
    }
    try {
        const resolvedProgram = await served.guard.resolved({ ...command, env: [rootPath] });
        if (!(await served.guard.checked())) {
            return { error: unguarded };
        }
        const ran = await served.programs.run(served.context, {
            args: supervised(served.guard.path, resolvedProgram, command, '-n'),
            program,
        });
        return {
            errors: ran.errors,
            exit: ran.exit,
            output: ran.output,
            ...(ran.exit === killedGuard ? { unsupervised: true } : {}),
        };
    } catch (error) {
        return { error: error instanceof Error ? error.message : String(error) };
    }
}

function soundly(steps: readonly Admin[]): boolean {
    try {
        sound(steps);
        return true;
    } catch {
        return false;
    }
}

// invariant: while a step runs, the next line is read beside it: the input ending then is the engine gone, which
// interrupts the plan as a hang-up does; a line that comes is kept for when the step is answered.
async function steps(
    served: Served,
    reads: Lines,
    output: Writer,
    hungUp: () => void,
): Promise<void> {
    let next = await reads.next();
    while (next !== undefined) {
        const running = step(served, request(next).run ?? []);
        const following = reads.next();
        const first = await Promise.race([
            running.then((answer) => ({ answer })),
            following.then((line) => ({ line })),
        ]);
        if ('line' in first && first.line === undefined) {
            hungUp();
            await running;
            return;
        }
        await answered(output, await running);
        next = await following;
    }
}

// invariant: the child reads the plan's admin steps first and asks for the rights once with `sudo -A -v`, its question
// built here from the steps it will run and the guard they run under; then it runs one admin step a line behind
// `sudo -n --` and the guard, and only one of those steps, word for word, until what it reads ends.
async function served(
    context: Context,
    programs: Runner,
    guard: Guard,
    pipes: Pipes,
    hungUp: () => void,
): Promise<void> {
    const reads = new Lines(pipes.input);
    const first = await reads.next();
    if (first === undefined) {
        throw new Error('EOF');
    }
    const asked = request(first);
    const plan = fromWire(asked.steps ?? []);
    const askpass = asked.askpass ?? '';
    if (!soundly(plan) || askpass === '' || plan.length === 0) {
        await answered(pipes.output, { refused: true });
        return;
    }
    let given = false;
    try {
        const ran = await programs.run(context, {
            args: ['-A', '-p', question(plan, guard.path), '-v'],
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
    await steps({ context, guard, programs, steps: plan }, reads, pipes.output, hungUp);
}

// invariant: the child of one plan, the only process that holds sudo's ticket, gives the ticket back with `sudo -k`
// however it ends: at the end of what it reads, on a refusal, and on a failure.
export async function serve(
    context: Context,
    programs: Runner,
    guard: Guard,
    pipes: Pipes,
    hungUp: () => void = () => undefined,
): Promise<void> {
    let failure: unknown;
    let failing = false;
    try {
        await served(context, programs, guard, pipes, hungUp);
    } catch (error) {
        failure = error;
        failing = true;
    }
    try {
        await forget(programs);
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
    context: Context,
    given: Runner,
    guard: Guard,
    pipes: Pipes,
    signals: Promise<Signal> | undefined,
): Promise<void> {
    const [inner, cancel] = withCancel(context);
    const { programs, settled, unswept } = tracked(given);
    const hangUp = Promise.withResolvers<Signal>();
    const serving = (async (): Promise<undefined | { readonly error: unknown }> => {
        try {
            await serve(inner, programs, guard, pipes, () => {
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

// value: the sha256 of a file read whole through the kernel, nothing when it cannot be read.
async function digestOf(kernel: Kernel, path: string): Promise<string | undefined> {
    const opened = await kernel.boot.openFile(path);
    if ('errno' in opened) {
        return undefined;
    }
    const hash = createHash('sha256');
    try {
        for (;;) {
            const read = await kernel.boot.read(opened.value, 65_536);
            if ('errno' in read) {
                return undefined;
            }
            if (read.value.length === 0) {
                return hash.digest('hex');
            }
            hash.update(read.value);
        }
    } finally {
        await kernel.boot.close(opened.value);
    }
}

// value: the guard beside the program this process runs from: in the folder of that program with every link of the
// path resolved, so a link to the program moves nothing; its bytes held to the digest the build fixed, which none
// matches when the build fixed none.
export async function guardOf(kernel: Kernel, digest: string): Promise<Guard> {
    const executable = kernel.self.executable;
    const real = await kernel.boot.realpath(executable);
    if ('errno' in real) {
        throw failed.because(executable, kernel.named(real.errno));
    }
    const path = guardIn(real.value.slice(0, real.value.lastIndexOf('/')) || '/');
    return {
        checked: async () => digest !== '' && (await digestOf(kernel, path)) === digest,
        path,
        resolved: async (command) => await resolved(kernel, command),
    };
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
        const pipes = { input: { read: standard.read } satisfies Reader, output };
        await childProcess(
            background(),
            new Programs(kernel, 'shared'),
            await guardOf(kernel, digest),
            pipes,
            promise,
        );
    } finally {
        unsignalled();
    }
}
