import { value, withValue } from './context.ts';
import type { Context } from './context.ts';

const reasonKey = Symbol('context.reason');

// value: the reason of what nothing named one for: the engine's own life.
export const unnamed = 'engine';

// invariant: a reason is the name of a job or of a part, never a word a person typed, since it is counted and shown.
export function because(context: Context, reason: string): Context {
    return withValue(context, reasonKey, reason);
}

export function reasonOf(context: Context): string {
    const held = value(context, reasonKey);
    return typeof held === 'string' ? held : unnamed;
}
