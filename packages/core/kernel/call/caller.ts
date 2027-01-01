import { value, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';

// value: the machine of this Mac that asks a call: its id, the one creation of it whoever let it in proved, and the name
// the gate read for it at that moment, none before the gate or when it could not be read.
export type Caller = { readonly creation: string; readonly id: string; readonly name?: string };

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
