import { value, withValue } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Machine } from '../../domain/machine.ts';
import type { Host } from './host.ts';
import { listed, notMade } from './listing.ts';
import { unread } from './record.ts';
import { watched } from './said.ts';

const lookup = Symbol('fleet lookup');

class Lookup {
    machines?: Promise<readonly Machine[]>;
}

// invariant: a call that changes nothing shares one list, and so does the lookup that opens a handle; what is not to
// share it, an act, a watch or a command run on a machine, looks again though it is asked from inside one.
export function looking(context: Context, shared = true): Context {
    if (!shared) {
        return withValue(context, lookup, undefined);
    }
    return value(context, lookup) instanceof Lookup
        ? context
        : withValue(context, lookup, new Lookup());
}

async function fleet(host: Host, context: Context): Promise<readonly Machine[]> {
    const opened = await host.open(context);
    const guests = await opened.guests(context);
    const [records] = await host.book.list(context);
    return listed(guests, records);
}

// value: the machines the records name, none of their guests asked: one whose make is not finished is not made.
export async function recorded(host: Host, context: Context): Promise<readonly Machine[]> {
    const [records] = await host.book.list(context);
    return records.map(({ document: one }) =>
        one.system === unread ? notMade(one) : { ...notMade(one), state: 'unread' },
    );
}

export async function sampled(host: Host, context: Context): Promise<readonly Machine[]> {
    const sample = value(context, lookup);
    if (sample instanceof Lookup) {
        sample.machines ??= fleet(host, context);
        return await sample.machines;
    }
    return await fleet(host, context);
}

async function marksOf(
    host: Host,
    context: Context,
    opened: Hypervisor,
): Promise<string | undefined> {
    const [records] = await host.book.list(context);
    const marks: [string, string | undefined][] = [];
    for (const { document } of records) {
        const stamp = await opened.stamp?.(context, document.id).catch(() => undefined);
        marks.push([document.id, stamp]);
    }
    return marks.some(([, stamp]) => stamp !== undefined) ? JSON.stringify(marks) : undefined;
}

// invariant: all watches on one host capture the same signal until an act replaces it and wakes every waiter.
export function observing(host: Host) {
    let change = new AbortController();
    const signal = (): AbortSignal => change.signal;
    return {
        signal,
        wake: () => {
            const previous = change;
            change = new AbortController();
            previous.abort();
        },
        watch: async (context: Context, changed: () => Promise<boolean>, since = signal()) => {
            if (context.signal.aborted) {
                return;
            }
            const opened = await host.open(context);
            await watched(context, changed, undefined, {
                since,
                changes: signal,
                stamp: async () => await marksOf(host, context, opened),
            });
        },
    };
}
