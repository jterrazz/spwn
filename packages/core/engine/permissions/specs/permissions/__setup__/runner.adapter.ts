import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Command, Ran } from '../../../../system/contract/local.ts';

// value: how one program of the fake ends: its exit status, and what it says on its errors.
export type Program = { readonly exits: number; readonly fails: string };

// value: the programs of a Mac as a proof hands them, each by its absolute path, behind the door of the system port,
// and every command they were run with, in order. A program the proof did not lay is no program, and runs nothing.
export class Runner {
    readonly asked: Command[] = [];
    readonly #programs: ReadonlyMap<string, Program>;

    constructor(programs: Readonly<Record<string, Program>>) {
        this.#programs = new Map(Object.entries(programs));
    }

    async run(_context: Context, command: Command): Promise<Ran> {
        this.asked.push(command);
        const program = this.#programs.get(command.program);
        if (program === undefined) {
            throw new Error(`no program ${command.program}`);
        }
        return await Promise.resolve({ errors: program.fails, exit: program.exits, output: '' });
    }
}

// value: every command run, as its words: the program, then its arguments.
export function words(asked: readonly Command[]): readonly string[] {
    return asked.map((one) => [one.program, ...(one.args ?? [])].join(' '));
}
