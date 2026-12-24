import { value, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';
import type { Beside } from './beside.ts';

// value: the key of a call's context that holds what runs a step inside a guest beside the acts on the others.
const stepper = Symbol('stepping');

class Stepper {
    readonly beside: Beside;

    constructor(beside: Beside) {
        this.beside = beside;
    }
}

// value: a context whose steps inside a guest run as `beside` runs them.
export function steppingOn(context: Context, beside: Beside): Context {
    return withValue(context, stepper, new Stepper(beside));
}

// invariant: only the command of one step runs so, never what reads or writes the engine's memory around it. An act
// run by no engine, or that lends nothing, runs its steps as they come.
export function steppingOf(context: Context): Beside {
    const held = value(context, stepper);
    return held instanceof Stepper ? held.beside : async (work) => await work();
}
