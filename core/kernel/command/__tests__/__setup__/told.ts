import type { Handler } from '../../../call/call.ts';
import { background } from '../../../confirmation/context.ts';
import { held } from '../../../failure/failure.ts';
import type { FailureError } from '../../../failure/failure.ts';
import { from } from '../../../failure/mode.ts';
import { Program } from '../../command.ts';

// value: one command of a table: what it is, its words, and the status, the answer and the refusal it is told.
export type Case = readonly [
    name: string,
    args: readonly string[],
    exit: number,
    answered: string,
    refusal: string,
];

type Told = readonly (readonly [string, number, string, string])[];

export function demo(calls: readonly Handler[]): Program {
    return new Program({ calls, name: 'demo' });
}

// value: what a program tells each command of a table, beside its name.
export async function tell(asked: Program, cases: readonly Case[]): Promise<Told> {
    return await Promise.all(
        cases.map(
            async ([name, args]) => [name, ...(await asked.told(background(), args))] as const,
        ),
    );
}

export function wanted(cases: readonly Case[]): Told {
    return cases.map(
        ([name, , exit, answered, refusal]) => [name, exit, answered, refusal] as const,
    );
}

// value: the failure a call or a command fails with, as declared; none when it does not fail.
export async function failure(running: Promise<unknown>): Promise<FailureError | undefined> {
    try {
        await running;
        return undefined;
    } catch (error) {
        return from(error);
    }
}

// value: what a face is handed of a command: its status, what it answered, its failure, and the codes of the
// failures that failure holds, one inside the other.
export async function handed(calls: readonly Handler[], args: readonly string[]): Promise<string> {
    const asked = demo(calls);
    const [exit, answered, refusal] = await asked.told(background(), args);
    const codes: string[] = [];
    const failed = await failure(asked.answer(background(), args, () => undefined));
    for (let at = failed; at !== undefined; at = held(at.unwrap())) {
        codes.push(at.mode.code);
    }
    const quoted = codes.map((code) => JSON.stringify(code)).join(' ');
    return `${String(exit)} ${JSON.stringify(answered)} ${JSON.stringify(refusal)} [${quoted}]`;
}

// value: a usage refused, with what is wrong said before it.
export function wrong(refused: string, why: string): string {
    return refused.replace('command.bad-usage: ', () => `command.bad-usage: ${why}. Usage: `);
}

// value: a usage refused for an option the command does not read.
export function unread(refused: string, option: string): string {
    return wrong(refused, `${option} is not an option here`);
}
