import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Command, Ran } from '../../../../system/contract/local.ts';

// value: what a program of the fake answers a command it is run with; one that throws could not run.
export type Answers = (command: Command) => Ran;

// value: the programs of a Mac as a proof hands them to the vault, each by its absolute path, and every command they
// were run with, in order. A program the proof did not lay is no program, and runs nothing.
export class Runner {
    readonly asked: Command[] = [];
    readonly #programs: ReadonlyMap<string, Answers>;

    constructor(programs: Readonly<Record<string, Answers>>) {
        this.#programs = new Map(Object.entries(programs));
    }

    async run(_context: Context, command: Command): Promise<Ran> {
        this.asked.push(command);
        const answers = this.#programs.get(command.program);
        if (answers === undefined) {
            throw new Error(`no program ${command.program}`);
        }
        return await Promise.resolve(answers(command));
    }
}
