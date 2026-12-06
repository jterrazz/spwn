import { value, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';

// value: the key of a call's context that holds what tells its operation lines.
const teller = Symbol('operating');

class Teller {
    readonly tell: (operation: unknown) => void;

    constructor(tell: (operation: unknown) => void) {
        this.tell = tell;
    }
}

// value: a context that tells each operation document handed to `tell` as a line of the wire.
export function operatingOn(context: Context, tell: (operation: unknown) => void): Context {
    return withValue(context, teller, new Teller(tell));
}

// value: what tells the operation lines of the call this context answers, none for a call that is not declared to
// last (plan amendment 160, JUDGEMENT-2026-12-05 section 1.5).
export function operating(context: Context): ((operation: unknown) => void) | undefined {
    const held = value(context, teller);
    return held instanceof Teller ? held.tell : undefined;
}
