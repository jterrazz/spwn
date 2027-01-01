import { value, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';

// value: the machine of this Mac that asks a call: its id, and the one creation of it whoever let it in proved.
export type Caller = { readonly creation: string; readonly id: string };

const caller = Symbol('call.caller');

class Asker {
    readonly machine: Caller;

    constructor(machine: Caller) {
        this.machine = machine;
    }
}

// invariant: the transport that let the machine in says who asks, and nothing takes it off.
export function callingAs(context: Context, machine: Caller): Context {
    return withValue(context, caller, new Asker(machine));
}

// value: none for a call its owner, a paired Mac or the engine asks.
export function calledBy(context: Context): Caller | undefined {
    const held = value(context, caller);
    return held instanceof Asker ? held.machine : undefined;
}
