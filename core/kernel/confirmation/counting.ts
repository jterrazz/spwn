import type { Value } from '../secret/value.ts';
import { value, withValue } from './context.ts';
import type { Context } from './context.ts';

const answers = Symbol('the commands a call runs on machines');

// value: how far a call is with the commands it runs on each machine: how many each answered, and the programs it has not
// answered yet.
class Answers {
    cut = false;
    unfinished: Error | undefined;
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

    late(call: string, ms: number): string {
        const time = `${String(Math.round(ms / 1000))} seconds`;
        const first = [...this.#of].find(([, at]) => at.waited.length > 0);
        if (first === undefined) {
            return `${call} took more than ${time}`;
        }
        const [machine, { count, waited }] = first;
        const [program = ''] = waited;
        // value: a shell says nothing to a person: it is what carries the words of a read.
        const running = program.endsWith('sh') ? '' : ` \`${program}\``;
        if (count === 0) {
            return `${machine} did not answer${running} within ${time}`;
        }
        const still = running === '' ? '' : `, and was still running${running}`;
        return `${machine} answered only ${String(count)} command${count === 1 ? '' : 's'} within ${time}${still}`;
    }
}

// value: a context whose commands on machines are counted, the sentence a call cut at its bound ends with, which says
// the machine it still waits for, or the call itself when it waits for none, and why the call could not finish in
// its time, when a part of it said so, and whether a command of it was cut.
export function counting(
    context: Context,
): readonly [
    Context,
    late: (call: string, ms: number) => string,
    unfinished: () => Error | undefined,
    cut: () => boolean,
] {
    const kept = new Answers();
    return [
        withValue(context, answers, kept),
        (call, ms) => kept.late(call, ms),
        () => kept.unfinished,
        () => kept.cut,
    ];
}

// value: tells a call that a command of it ran past the time of a reading, whatever its other parts make of it.
export function wasCut(context: Context): void {
    const kept = value(context, answers);
    if (kept instanceof Answers) {
        kept.cut = true;
    }
}

// value: tells a call that must answer in time that work it needs goes on without it, and whether the call is one: any
// other waits for the work instead. The call then ends with that, whatever its other parts make of it.
export function unfinished(context: Context, why: Error): boolean {
    const kept = value(context, answers);
    if (!(kept instanceof Answers)) {
        return false;
    }
    kept.unfinished ??= why;
    return true;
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
    readonly run: (
        context: Context,
        machine: string,
        command: readonly string[],
        input?: Value,
    ) => Promise<T>;
};

// invariant: a command is counted by its program alone, never by its words, which may hold what is the owner's.
export function counted<T, R extends Runs<T>>(reached: R): R {
    return {
        ...reached,
        run: async (
            context: Context,
            machine: string,
            command: readonly string[],
            input?: Value,
        ) => {
            const kept = value(context, answers);
            const ran = reached.run(context, machine, command, input);
            return kept instanceof Answers
                ? await kept.waited(machine, programOf(command), ran)
                : await ran;
        },
    };
}
