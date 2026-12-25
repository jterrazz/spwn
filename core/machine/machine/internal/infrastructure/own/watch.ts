import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Machine } from '../../domain/machine.ts';
import type { Host } from './host.ts';
import { notMade } from './listing.ts';
import { Looks } from './looks.ts';
import { lookupOf } from './lookup.ts';
import { unread } from './record.ts';
import { watched } from './said.ts';

// value: the machines the records name, none of their guests asked: one whose make is not finished is not made.
export async function recorded(host: Host, context: Context): Promise<readonly Machine[]> {
    const [records] = await host.book.list(context);
    return records.map(({ document: one }) =>
        one.system === unread ? notMade(one) : { ...notMade(one), state: 'unread' },
    );
}

export async function sampled(host: Host, context: Context): Promise<readonly Machine[]> {
    const sample = lookupOf(context);
    if (sample === undefined) {
        return await host.changes.looks.taken(context);
    }
    if (sample.machines === undefined) {
        sample.asker = context.signal;
        sample.machines = host.changes.looks.taken(context);
    }
    const shared = sample.machines;
    try {
        return await shared;
    } catch (error) {
        // invariant: a list ended with the call that asked it is no answer for the others that share it.
        if (sample.asker?.aborted !== true || context.signal.aborted) {
            throw error;
        }
        if (sample.machines === shared) {
            sample.machines = undefined;
        }
        return await sampled(host, context);
    }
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
        looks: new Looks(host),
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
