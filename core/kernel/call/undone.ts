import { failed } from '../failure/failure.ts';
import type { FailureError } from '../failure/failure.ts';
import { Mode } from '../failure/mode.ts';
import { typed } from '../program/typed.ts';
import type { Wired } from '../schema/schema.ts';

// value: what a call for several machines declares of its own answer: the machines it did not do, and what asks
// them again, said after `try`, declared as `spwn <command>` and filled before any name joins it.
export type Undone = {
    readonly again: string;
    readonly machines: (answer: unknown) => readonly string[];
};

export const someUndone = new Mode({
    code: 'call.some-not-done',
    repair: 'read why beside each machine in the answer, solve it, then ask those machines again',
    type: failed,
    when: 'some machines were not done; the answer names each with why, and the others are done',
});

// invariant: the answer read is the one the declaration answers.
function answered<Out>(_answer: unknown, _answers: Wired<Out>): _answer is Out {
    return true;
}

export function undoneIn<Out>(
    answers: Wired<Out>,
    again: string,
    machines: (answer: Out) => readonly string[],
): Undone {
    return { again, machines: (answer) => (answered(answer, answers) ? machines(answer) : []) };
}

// invariant: one code whatever the call, about the machines not done, with the command that asks them again; none when each is done.
export function undoneOf(undone: undefined | Undone, answer: unknown): FailureError | undefined {
    const machines = undone?.machines(answer) ?? [];
    if (undone === undefined || machines.length === 0) {
        return undefined;
    }
    return someUndone.of(machines.join(', '), typed(undone.again));
}
