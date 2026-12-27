import { value, withValue } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Machine } from '../../domain/machine.ts';

const lookup = Symbol('fleet lookup');

// value: one list of the machines, shared by those that ask within a call.
export class Lookup {
    machines: Promise<readonly Machine[]> | undefined;
    // value: the call that asked the list, whose end ends it.
    asker: AbortSignal | undefined;
}

// invariant: a call that changes nothing shares one list, and so does the lookup that opens a handle; what is not to
// share it, an act or a watch, looks again though it is asked from inside one, and a command run on a
// machine is held to what the machine is then (`Looks`).
export function looking(context: Context, shared = true): Context {
    if (!shared) {
        return withValue(context, lookup, undefined);
    }
    return value(context, lookup) instanceof Lookup
        ? context
        : withValue(context, lookup, new Lookup());
}

// value: the shared look of a call, none where it shares none.
export function lookupOf(context: Context): Lookup | undefined {
    const held = value(context, lookup);
    return held instanceof Lookup ? held : undefined;
}

// value: a look that holds a list already taken.
export function holding(context: Context, machines: readonly Machine[]): Context {
    const held = new Lookup();
    held.machines = Promise.resolve(machines);
    return withValue(context, lookup, held);
}
