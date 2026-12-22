import { field } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import { typedOf } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { markOf, recognised } from '../../../../kernel/confirmation/known.ts';
import type { Known } from '../../../../kernel/confirmation/known.ts';
import type { Machine } from '../domain/machine.ts';
import type { Host } from './gateway/host.ts';
import type { Machines } from './machines.ts';

// value: the mark of a machine as it is now: its creation and its name; empty where no record says when it was made.
export async function seenOf(context: Context, host: Host, one: Machine): Promise<string> {
    const creation = (await host.creation?.(context, one.id)) ?? '';
    return creation === '' ? '' : markOf(creation, one.name);
}

// value: a machine as a person and a program each know it, beside the fleet it is in: a build guest is no other
// machine, since no face shows one.
export function knownIn(fleet: readonly Machine[], one: Machine, seen: string): Known {
    const { id, name } = one;
    const others = fleet.filter(
        (other) => other.id !== id && other.name === name && other.build !== true,
    );
    return {
        id,
        name,
        others: others.map((other) => other.id),
        seen,
    };
}

// invariant: a name typed for a call that acts on a machine is judged against that machine as it is now, before the
// call runs; a call with nothing typed waits for its word as it did.
export function knowing(handler: Handler, machines: Machines): Handler {
    return {
        invoke: async (context, raw, each) => {
            const { knows = '' } = handler.meta();
            const judged =
                typedOf(context) === ''
                    ? context
                    : recognised(context, await machines.known(context, field(raw, knows)));
            return await handler.invoke(judged, raw, each);
        },
        meta: () => handler.meta(),
    };
}
