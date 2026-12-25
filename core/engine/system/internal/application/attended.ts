import type { Context } from '../../../../kernel/confirmation/context.ts';
import { reasonOf } from '../../../../kernel/confirmation/reason.ts';
import { failed, interrupted } from '../../contract/errors.ts';
import type { Kernel } from '../../contract/kernel.ts';
import type { Command } from '../../contract/local.ts';
import type { Attended as Attends } from '../../contract/terminal.ts';
import { environmentOf, resolved } from './resolved.ts';

// value: the programs of a computer run at the terminal of this process, on the three streams it was started with.
export class Attended implements Attends {
    readonly #kernel: Kernel;

    constructor(kernel: Kernel) {
        this.#kernel = kernel;
    }

    // invariant: a command is resolved as a run resolves it and handed its environment alone. It stays in the process
    // group of this process, on its streams, so it reads the terminal the person types at, and a signal the terminal
    // sends, an interrupt included, reaches it as it reaches this process: the context is not what ends it, the person
    // is. Its exit status is the answer; a program that could not start, or was ended by a signal, is a failure.
    async attend(context: Context, command: Command): Promise<number> {
        if (context.signal.aborted) {
            throw interrupted.because(command.program, context.signal.reason);
        }
        const program = await resolved(this.#kernel, command);
        const started = await this.#kernel.spawn({
            args: [...(command.args ?? [])],
            environment: environmentOf(command),
            ...(command.dir === undefined || command.dir === '' ? {} : { folder: command.dir }),
            program,
            reason: reasonOf(context),
            session: false,
            streams: 'attended',
        });
        if ('errno' in started) {
            throw failed.because(command.program, this.#kernel.named(started.errno));
        }
        const exit = await started.value.exited;
        if ('signal' in exit) {
            throw interrupted.because(command.program, `signal: ${exit.signal}`);
        }
        return exit.code;
    }
}
