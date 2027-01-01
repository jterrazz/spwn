import { field } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import { calledBy } from '../../../../kernel/call/caller.ts';
import { typedOf } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { changed, markOf, recognised, untold } from '../../../../kernel/confirmation/known.ts';
import type { Known } from '../../../../kernel/confirmation/known.ts';
import type { Detail } from '../../contract/documents.ts';
import type { Machine } from '../domain/machine.ts';
import type { Host, Judged } from './gateway/host.ts';
import { leaving } from './leaving.ts';
import type { Machines } from './machines.ts';
import { hosting } from './shown.ts';

// value: the mark of a machine as it is now: its creation and its name; empty where no record says when it was made.
async function seenOf(context: Context, host: Host, one: Machine): Promise<string> {
    const creation = (await host.creation?.(context, one.id)) ?? '';
    return creation === '' ? '' : markOf(creation, one.name);
}

// value: what a machine shown says of its door when it is shut, and for the question of its delete: its mark, whose its
// guest is, and the mark of a doubt about it. A reading that fails is said unread, never proved, and leaves the machine
// shown.
export async function askedOf(
    context: Context,
    host: Host,
    one: Machine,
): Promise<Pick<Detail, 'door' | 'doubt' | 'proof' | 'seen'>> {
    const seen = await seenOf(context, host, one);
    const judged =
        one.state === 'not-made'
            ? undefined
            : await host.proof?.(context, one).catch((): Judged => ({ proof: 'unread' }));
    const door = one.state === 'running' ? await host.shut?.(context, one.id) : undefined;
    return { ...(door === undefined ? {} : { door }), ...(seen === '' ? {} : { seen }), ...judged };
}

// value: a machine as a person and a program each know it, beside the fleet it is in: a build guest is no other
// machine, since no face shows one.
function knownIn(fleet: readonly Machine[], one: Machine, seen: string): Known {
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

// value: the machine a word names as a person and a program each know it.
export async function knownBy(machines: Machines, context: Context, raw: string): Promise<Known> {
    const { machine } = await leaving(machines, context, raw);
    const seen = await seenOf(context, machines.host, machine);
    const fleet = await hosting(machine.name, machines.host.machines(context));
    return knownIn(fleet, machine, seen);
}

// invariant: a mark given for a machine is held against the machine of that name as it is now: another one made under
// it since, or a rename, refuses. A machine that deletes always gives one, and one nothing tells from the next is never
// its.
export async function meant(
    machines: Machines,
    context: Context,
    { name, seen = '' }: { readonly name: string; readonly seen?: string },
): Promise<void> {
    if (seen === '' && calledBy(context) === undefined) {
        return;
    }
    const known = await knownBy(machines, context, name);
    if (known.seen === '') {
        throw untold.of(known.name);
    }
    if (seen !== known.seen) {
        throw changed.of(known.name);
    }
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
                    : recognised(context, await knownBy(machines, context, field(raw, knows)));
            return await handler.invoke(judged, raw, each);
        },
        meta: () => handler.meta(),
    };
}
