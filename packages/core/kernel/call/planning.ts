import { value, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';

const planningKey = Symbol('call.planning');

// value: a context in which a call answers its plan and changes nothing.
export function planning(context: Context): Context {
    return withValue(context, planningKey, true);
}

// value: the context a plan reads what is in: the calls it asks answer as they are, never their plan.
export function reading(context: Context): Context {
    return withValue(context, planningKey, false);
}

export function isPlanning(context: Context): boolean {
    return value(context, planningKey) === true;
}
