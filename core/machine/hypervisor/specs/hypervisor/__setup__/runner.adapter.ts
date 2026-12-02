import { interrupted, noProgram, tooLoud } from '../../../../../engine/system/contract/errors.ts';
import type { Command, Ran } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: a program of the runner's computer: what it says, on which stream, and how it ends, or what it answers to
// each command it is run with.
export type Program = {
    readonly answers?: (command: Command) => Promise<Ran> | Ran;
    readonly exits?: number;
    readonly fails?: string;
    readonly says?: string;
};

// value: a runner held in memory: each program by its absolute path, and every command it was asked, in order. A
// program it does not hold is `system.no-program`, a run past its bound `system.too-much-output`, and a run asked on a
// context already ended `system.interrupted`, as the door answers them.
export class Runner {
    readonly programs: Readonly<Record<string, Program>>;
    readonly #asked: Command[] = [];

    constructor(programs: Readonly<Record<string, Program>> = {}) {
        this.programs = programs;
    }

    asked(): readonly Command[] {
        return [...this.#asked];
    }

    async run(context: Context, command: Command): Promise<Ran> {
        this.#asked.push(command);
        const program = Object.hasOwn(this.programs, command.program)
            ? this.programs[command.program]
            : undefined;
        if (program === undefined) {
            throw noProgram.of(command.program);
        }
        const ran = (await program.answers?.(command)) ?? {
            errors: program.fails ?? '',
            exit: program.exits ?? 0,
            output: program.says ?? '',
        };
        const most = command.most === undefined || command.most <= 0 ? 1024 * 1024 : command.most;
        if (context.signal.aborted) {
            throw interrupted.of(command.program);
        }
        if (ran.output.length + ran.errors.length > most) {
            throw tooLoud.of(command.program);
        }
        return ran;
    }
}

// value: each command as its words: the program, then its arguments.
export function words(commands: readonly Command[]): readonly (readonly string[])[] {
    return commands.map((command) => [command.program, ...(command.args ?? [])]);
}
