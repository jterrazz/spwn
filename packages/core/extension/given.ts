import { steppingOf } from '../kernel/call/stepping.ts';
import type { Context } from '../kernel/confirmation/context.ts';
import type { Step } from '../kernel/step/step.ts';
import type { Machine, Ran } from './machine.ts';

// invariant: a step inside a guest changes that guest alone, so others go on beside it; one on this Mac runs alone.
export async function aside<T>(
    context: Context,
    machine: Pick<Machine, 'guest'>,
    run: (inside: Context) => Promise<T>,
): Promise<T> {
    return machine.guest() ? await steppingOf(context)(run) : await run(context);
}

// invariant: a step runs on a machine with the input it holds, by the words handed, its own when none are.
export async function ranStep(
    context: Context,
    machine: Machine,
    step: Step,
    words: readonly string[] = step.run(),
): Promise<Ran> {
    const input = step.input();
    return await aside(context, machine, async (inside) =>
        input === undefined
            ? await machine.run(inside, ...words)
            : await machine.runGiven(inside, input, ...words),
    );
}
