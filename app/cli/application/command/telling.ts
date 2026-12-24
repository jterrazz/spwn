import { operatingOn } from '@spwn/core/kernel/command/operation';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Output } from '../gateway/output.ts';
import { field } from './reach.ts';
import type { Run } from './run.ts';

// value: the names of the steps an operation has begun, in their order, as the engine tells them.
function stepsOf(operation: unknown): readonly string[] {
    const steps: unknown =
        typeof operation === 'object' && operation !== null
            ? Reflect.get(operation, 'steps')
            : undefined;
    return Array.isArray(steps) ? steps.map((step) => field(step, 'name')) : [];
}

// invariant: a call that lasts and is one of those `told` says each step it begins, once, with the hour, on the stream of refusals, so
// its answer stays what it is; a program that reads data is told none.
export function telling(run: Run, context: Context, out: Output, args: readonly string[]): Context {
    const { drawn, header, named, now = () => new Date(), told = [] } = run.composed;
    const [call = ''] = named?.(args) ?? [];
    if (out !== drawn || header === undefined || !told.includes(call)) {
        return context;
    }
    let said = 0;
    return operatingOn(context, (operation) => {
        const names = stepsOf(operation);
        for (const name of names.slice(said)) {
            header.step(name, now());
        }
        said = Math.max(said, names.length);
    });
}
