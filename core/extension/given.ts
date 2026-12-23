import type { Context } from '../kernel/confirmation/context.ts';
import type { Step } from '../kernel/step/step.ts';
import type { Machine, Ran } from './machine.ts';

// invariant: a step runs on a machine with the input it holds, by the words handed, its own when none are.
export async function ranStep(
    context: Context,
    machine: Machine,
    step: Step,
    words: readonly string[] = step.run(),
): Promise<Ran> {
    const input = step.input();
    return input === undefined
        ? await machine.run(context, ...words)
        : await machine.runGiven(context, input, ...words);
}
