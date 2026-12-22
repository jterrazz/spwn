import { value, withValue } from './context.ts';
import type { Context } from './context.ts';

const answers = Symbol('the commands a call runs on machines');

// value: how far a call is with the commands it runs on each machine: how many each answered, and the programs it has not
// answered yet.
class Answers {
    readonly #of = new Map<string, { count: number; readonly waited: string[] }>();

    async waited<T>(machine: string, program: string, ran: Promise<T>): Promise<T> {
        const at = this.#of.get(machine) ?? { count: 0, waited: [] };
        this.#of.set(machine, at);
        at.waited.push(program);
        try {
            return await ran;
        } finally {
            at.waited.splice(at.waited.indexOf(program), 1);
            at.count += 1;
        }
    }

    said(): string {
        const first = [...this.#of].find(([, at]) => at.waited.length > 0);
        if (first === undefined) {
            return '';
        }
        const [machine, { count, waited }] = first;
        return `${machine} had answered ${String(count)} command${count === 1 ? '' : 's'}, and not \`${waited[0] ?? ''}\` yet`;
    }
}

// value: a context whose commands on machines are counted, and the sentence that says which one it still waits for, empty
// when it waits for none.
export function counting(context: Context): readonly [Context, () => string] {
    const kept = new Answers();
    return [withValue(context, answers, kept), () => kept.said()];
}

// value: the program a command runs, by its own name: the one `env` runs when `env` opens the command, past the
// variables it sets and the options it takes.
function programOf(command: readonly string[]): string {
    const [first = '', ...rest] = command.map((word) => word.split('/').at(-1) ?? '');
    if (first !== 'env') {
        return first;
    }
    const at = rest.findIndex(
        (_, one) =>
            !(command[one + 1] ?? '').startsWith('-') &&
            !(command[one + 1] ?? '').includes('=') &&
            command[one] !== '-u',
    );
    return rest[at] ?? first;
}

type Runs<T> = {
    readonly run: (context: Context, machine: string, command: readonly string[]) => Promise<T>;
};

// invariant: a command is counted by its program alone, never by its words, which may hold what is the owner's.
export function counted<T, R extends Runs<T>>(reached: R): R {
    return {
        ...reached,
        run: async (context: Context, machine: string, command: readonly string[]) => {
            const kept = value(context, answers);
            const ran = reached.run(context, machine, command);
            return kept instanceof Answers
                ? await kept.waited(machine, programOf(command), ran)
                : await ran;
        },
    };
}
