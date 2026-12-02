import type { Handler } from '../../../../../kernel/call/call.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Exit } from '../../../../../kernel/failure/failure.ts';

// value: one declared outcome of a call, as the command derived from its declaration tells it: the call and the
// outcome proved, the calls it is asked of, its words, and the exit and the two streams it must tell exactly.
export type Outcome = {
    readonly answered: string;
    readonly args: readonly string[];
    readonly call: string;
    readonly calls: readonly Handler[];
    readonly exit: Exit;
    readonly outcome: string;
    readonly refused: string;
};

// value: what one outcome told, beside what it must tell, in the order the outcomes are asked: each changes the host
// the next is asked of.
export async function told(
    outcomes: readonly Outcome[],
): Promise<readonly [got: readonly unknown[], want: readonly unknown[]]> {
    const got = await outcomes.reduce<Promise<unknown[]>>(async (before, one) => {
        const done = await before;
        const [exit, answered, refused] = await new Program({ calls: one.calls, name: 'spwn' }).told(
            background(),
            one.args,
        );
        return [...done, [one.call, one.outcome, exit, answered, refused]];
    }, Promise.resolve([]));
    return [got, outcomes.map((one) => [one.call, one.outcome, one.exit, one.answered, one.refused])];
}

// value: what the outcomes leave unproved of the calls: a call with no success, a call that destroys with no proof it
// asks first, and a mode a call declares that no outcome proves; empty when every one is proved.
export function unproved(outcomes: readonly Outcome[], calls: readonly Handler[]): readonly string[] {
    const proven = new Set(outcomes.map((one) => `${one.call} ${one.outcome}`));
    return calls.flatMap((handler) => {
        const meta = handler.meta();
        return [
            ...(proven.has(`${meta.name} done`) ? [] : [`${meta.name} has no specification of its success`]),
            ...(!meta.confirms || proven.has(`${meta.name} confirmation.needed`)
                ? []
                : [`${meta.name} destroys, and no specification proves it asks first`]),
            ...meta.errors
                .filter((mode) => !proven.has(`${meta.name} ${mode.code}`))
                .map((mode) => `${meta.name} declares ${mode.code} and no specification proves it`),
        ];
    });
}
