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

// value: a step of a guest, handed the context everything it asks is asked with.
export type Step<T> = (inside: Context) => Promise<T>;

const asItComes: Beside = async (work) => await work();

// invariant: a step writes nothing but its own guest's record, never what an act on another machine writes.
// invariant: what a step asks is asked with the context it is handed; with the act's own, it would wait for itself.
// value: how an act runs a step of its guest; as it comes, where no engine runs it or it lends nothing.
export function steppingOf(context: Context): <T>(step: Step<T>) => Promise<T> {
    const held = value(context, stepper);
    const beside = held instanceof Stepper ? held.beside : asItComes;
    return async (step) => await beside(async () => await step(steppingOn(context, asItComes)));
}
