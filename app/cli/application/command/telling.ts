import { operatingOn } from '@spwn/core/kernel/command/operation';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Output } from '../gateway/output.ts';
import { field } from './reach.ts';
import type { Run } from './run.ts';

// value: a step an operation has begun, by its name, and whether it runs.
type Step = { readonly name: string; readonly runs: boolean };

// value: how the engine opens the step of an operation that waits for another act.
const waiting = 'wait for ';

// value: the steps an operation has begun, in their order, as the engine tells them.
function stepsOf(operation: unknown): readonly Step[] {
    const steps: unknown =
        typeof operation === 'object' && operation !== null
            ? Reflect.get(operation, 'steps')
            : undefined;
    return Array.isArray(steps)
        ? steps.map((step) => ({
              name: field(step, 'name'),
              runs: field(step, 'state') === 'running',
          }))
        : [];
}

// invariant: a call that lasts and is one of those `told` says each step it begins, once, with the hour, on the stream of refusals, so
// its answer stays what it is; any other says only what it waits for, while it waits. A program that reads data is told
// none.
export function telling(run: Run, context: Context, out: Output, args: readonly string[]): Context {
    const { drawn, header, named, now = () => new Date(), told = [] } = run.composed;
    const [call = ''] = named?.(args) ?? [];
    if (out !== drawn || header === undefined) {
        return context;
    }
    const every = told.includes(call);
    let said = 0;
    return operatingOn(context, (operation) => {
        const steps = stepsOf(operation);
        for (const { name, runs } of steps.slice(said)) {
            if (every || (runs && name.startsWith(waiting))) {
                header.step(name, now());
            }
        }
        said = Math.max(said, steps.length);
    });
}
