import { value, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';

// value: what runs a long part of an act beside the others: the keys it lends meanwhile are taken back before it
// answers.
export type Beside = <T>(work: () => Promise<T>) => Promise<T>;

// value: the key of a call's context that holds what runs its long part beside the others.
const lender = Symbol('beside');

class Lender {
    readonly beside: Beside;

    constructor(beside: Beside) {
        this.beside = beside;
    }
}

// value: a context whose act runs its long part as `beside` runs it.
export function besideOn(context: Context, beside: Beside): Context {
    return withValue(context, lender, new Lender(beside));
}

// invariant: what the lent keys cover may have changed once the part ends, so the act reads it again. An act run by no
// engine runs the part as it comes.
export function besideOf(context: Context): Beside {
    const held = value(context, lender);
    return held instanceof Lender ? held.beside : async (work) => await work();
}
