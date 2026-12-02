import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { failed, interrupted, noProgram, rootKept } from '../../../contract/errors.ts';
import type { Kernel, Signal } from '../../../contract/kernel.ts';
import type { Runner } from '../../../contract/local.ts';
import type { Admin, Pipes, Reader, Writer } from '../../../contract/root.ts';
import { Runner as Programs } from '../runner.ts';
import { argv, authorized, program, question, sound } from './steps.ts';
import { answered, fromWire, Lines, request } from './wire.ts';
import type { Answer } from './wire.ts';

// value: a signal as Go names it in what it says.
const spoken: Readonly<Record<Signal, string>> = {
    SIGHUP: 'hangup',
    SIGINT: 'interrupt',
    SIGTERM: 'terminated',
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

async function step(
    context: Context,
    programs: Runner,
    steps: readonly Admin[],
    words: readonly string[],
): Promise<Answer> {
    const [named, ...args] = words;
    if (named === undefined) {
        return { refused: true };
    }
    const command = { args, program: named };
    if (!authorized(steps, command)) {
        return { refused: true };
    }
    let sudo: readonly string[];
    try {
        sudo = argv(command, '-n');
    } catch {
        return { refused: true };
    }
    try {
        const ran = await programs.run(context, { args: sudo, program });
        return { errors: ran.errors, exit: ran.exit, output: ran.output };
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

// invariant: the child reads the plan's admin steps first and asks for the rights once with `sudo -A -v`, its question
// built here from the steps it will run; then it runs one admin step a line behind `sudo -n --`, and only one of those
// steps, word for word, until what it reads ends.
async function served(
    context: Context,
    programs: Runner,
    input: Reader,
    output: Writer,
): Promise<void> {
    const reads = new Lines(input);
    const first = await reads.next();
    if (first === undefined) {
        throw new Error('EOF');
    }
    const asked = request(first);
    const steps = fromWire(asked.steps ?? []);
    const askpass = asked.askpass ?? '';
    if (!soundly(steps) || askpass === '' || steps.length === 0) {
        await answered(output, { refused: true });
        return;
    }
    let given = false;
    try {
        const ran = await programs.run(context, {
            args: ['-A', '-p', question(steps), '-v'],
            env: [`SUDO_ASKPASS=${askpass}`],
            program,
        });
        given = ran.exit === 0;
    } catch {
        given = false;
    }
    if (!given) {
        await answered(output, { refused: true });
        return;
    }
    await answered(output, {});
    for (let next = await reads.next(); next !== undefined; next = await reads.next()) {
        await answered(output, await step(context, programs, steps, request(next).run ?? []));
    }
}

// invariant: the child of one plan, the only process that holds sudo's ticket, gives the ticket back with `sudo -k`
// however it ends: at the end of what it reads, on a refusal, and on a failure.
export async function serve(context: Context, programs: Runner, pipes: Pipes): Promise<void> {
    let failure: unknown;
    let failing = false;
    try {
        await served(context, programs, pipes.input, pipes.output);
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

// value: the programs a child runs, and the end of every run still going, which settles once each has answered or
// failed.
function tracked(programs: Runner): {
    readonly programs: Runner;
    readonly settled: () => Promise<void>;
} {
    const running = new Set<Promise<void>>();
    return {
        programs: {
            run: async (context, command) => {
                const { promise, resolve } = Promise.withResolvers<undefined>();
                running.add(promise);
                try {
                    return await programs.run(context, command);
                } finally {
                    running.delete(promise);
                    resolve(undefined);
                }
            },
        },
        settled: async () => {
            await Promise.all(running);
        },
    };
}

// invariant: a signal that ends the child gives the ticket back before it ends, as its end does; what it was running is
// ended with the context it was run in, and waited for before the ticket is given back and the child exits.
export async function childProcess(
    context: Context,
    given: Runner,
    pipes: Pipes,
    signals: Promise<Signal> | undefined,
): Promise<void> {
    const [inner, cancel] = withCancel(context);
    const { programs, settled } = tracked(given);
    const serving = (async (): Promise<undefined | { readonly error: unknown }> => {
        try {
            await serve(inner, programs, pipes);
            return undefined;
        } catch (error) {
            return { error };
        }
    })();
    try {
        const first = await Promise.race([serving, ...(signals === undefined ? [] : [signals])]);
        if (typeof first === 'string') {
            cancel();
            await settled();
            try {
                await forget(programs);
            } catch (error) {
                throw interrupted.because(spoken[first], error);
            }
            throw interrupted.of(spoken[first]);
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
// runs is served by the one ticket the owner's answer gave; ended by an interrupt, a termination or the hang-up of what
// started it, each of which gives the rights back before it ends.
export async function rootPlan(kernel: Kernel): Promise<void> {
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
        const pipes = { input: { read: standard.read }, output };
        await childProcess(background(), new Programs(kernel, 'shared'), pipes, promise);
    } finally {
        unsignalled();
    }
}
