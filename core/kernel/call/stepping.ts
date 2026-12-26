import { value, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';
import type { Beside } from './beside.ts';

// value: the key of a call's context that holds what runs a step of one guest, a command inside it, its boot or its
// stop, beside the acts on the others.
const stepper = Symbol('stepping');

class Stepper {
    readonly beside: Beside;

    constructor(beside: Beside) {
        this.beside = beside;
    }
}

// value: a context whose steps of a guest run as `beside` runs them.
export function steppingOn(context: Context, beside: Beside): Context {
    return withValue(context, stepper, new Stepper(beside));
}

// invariant: a step writes nothing but its own guest's record, never what an act on another machine writes.
// value: how an act runs a step of its guest; as it comes, where no engine runs it or it lends nothing.
export function steppingOf(context: Context): Beside {
    const held = value(context, stepper);
    return held instanceof Stepper ? held.beside : async (work) => await work();
}
