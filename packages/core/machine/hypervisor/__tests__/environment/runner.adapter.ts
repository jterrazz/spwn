import {
    interrupted,
    noProgram,
    tooLoud,
    UnstartedError,
} from '../../../../engine/system/contract/errors.ts';
import type { Command, Ending, Ran } from '../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';

// value: a program of the runner's computer: what it says, on which stream, and how it ends, or what it answers to
// each command it is run with, in its context.
export type Program = {
    readonly answers?: (command: Command, context: Context) => Promise<Said> | Said;
    readonly exits?: number;
    readonly fails?: string;
    readonly says?: string;
};

// value: what a program answers, and its output in the chunks it arrived in, when the proof says them: its output
// whole in one chunk when it does not.
export type Said = Ran & { readonly chunks?: readonly string[] };

// value: what a program said, its output told to the command's hearer chunk by chunk first.
function heardBy(command: Command, said: Said): Ran {
    const { chunks, ...ran } = said;
    for (const chunk of chunks ?? (ran.output === '' ? [] : [ran.output])) {
        command.heard?.(chunk);
    }
    return ran;
}

// value: the most of a command's output that is held.
function boundOf({ most = 0 }: Command): number {
    return most <= 0 ? 1024 * 1024 : most;
}

// value: how a program ends whose context ended before it was started.
export function neverStarted(program: string): never {
    throw new UnstartedError(interrupted, program);
}

// value: a runner held in memory: each program by its absolute path, and every command it was asked, in order. A
// program it does not hold is `system.no-program`, a run past its bound `system.too-much-output`, and a run asked on a
// context already ended `system.interrupted`, as the door answers them. What a program says on its output is told to
// the command's `heard` as it arrives, chunk by chunk, before the run answers, as the door tells it, and its
// `started` is told the number of the run as it begins. A signal to a group is told to the proof that hears them.
export class Runner {
    readonly programs: Readonly<Record<string, Program>>;
    readonly #asked: Command[] = [];
    readonly #hears: (leader: number, signal: Ending) => void;

    constructor(
        programs: Readonly<Record<string, Program>> = {},
        hears: (leader: number, signal: Ending) => void = () => {},
    ) {
        this.programs = programs;
        this.#hears = hears;
    }

    async signalled(leader: number, signal: Ending): Promise<void> {
        this.#hears(leader, signal);
        await Promise.resolve();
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
            throw new UnstartedError(noProgram, command.program);
        }
        const answering = program.answers?.(command, context);
        command.started?.(4242);
        const ran = heardBy(
            command,
            (await answering) ?? {
                errors: program.fails ?? '',
                exit: program.exits ?? 0,
                output: program.says ?? '',
            },
        );
        const most = boundOf(command);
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
