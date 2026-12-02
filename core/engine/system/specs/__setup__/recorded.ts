import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { noProgram } from '../../contract/errors.ts';
import type { Command, Ran, Runner } from '../../contract/local.ts';

// value: what a program of the computer answers the command it is run with.
export type Answers = (command: Command) => Ran;

// value: a computer whose programs are answers at the exact names they are run by, which keeps every command it is
// asked, in order; a name it holds no program at is no program, once the command is kept. It is the runner a typed
// program is held to here, until the emulated machine runs `sudo`, `git` and `codesign` as its programs.
export class Recorded implements Runner {
    readonly #asked: Command[] = [];
    readonly #programs: ReadonlyMap<string, Answers>;

    constructor(programs: Readonly<Record<string, Answers>>) {
        this.#programs = new Map(Object.entries(programs));
    }

    asked(): readonly Command[] {
        return [...this.#asked];
    }

    async run(context: Context, command: Command): Promise<Ran> {
        this.#asked.push(command);
        const answers = this.#programs.get(command.program);
        if (answers === undefined) {
            throw noProgram.of(command.program);
        }
        return await Promise.resolve(answers(command));
    }
}

// value: the words of each command, its program first, for a test to say what ran: a command holds its input as a
// secret, which is never printed.
export function words(commands: readonly Command[]): readonly (readonly string[])[] {
    return commands.map((command) => [command.program, ...(command.args ?? [])]);
}

// value: each command as one line of its words joined by a space, as a person reads what ran.
export function lines(commands: readonly Command[]): readonly string[] {
    return words(commands).map((one) => one.join(' '));
}

// value: the code of the failure an act threw, empty when it threw none.
export async function code(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return held(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

// value: what an act threw, nothing when it threw none.
export async function thrown(act: () => Promise<unknown>): Promise<unknown> {
    try {
        await act();
    } catch (error) {
        return error;
    }
    return undefined;
}
