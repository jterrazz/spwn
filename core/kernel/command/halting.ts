import type { Meta } from '../call/call.ts';
import { value, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';

// value: the key of a context that holds what hears of the cancel of a call that halts.
const hearer = Symbol('halting');

type Hears = (meta: Meta, ended: boolean) => void;

class Hearer {
    readonly hears: Hears;

    constructor(hears: Hears) {
        this.hears = hears;
    }
}

// value: what hears that a cancel was sent, then, `ended`, that the call answered all the same.
export function haltingOn(context: Context, hears: Hears): Context {
    return withValue(context, hearer, new Hearer(hears));
}

export function halted(context: Context, meta: Meta, ended = false): void {
    const held = value(context, hearer);
    if (held instanceof Hearer) {
        held.hears(meta, ended);
    }
}
