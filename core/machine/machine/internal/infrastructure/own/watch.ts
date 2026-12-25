import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Machine } from '../../domain/machine.ts';
import type { Host } from './host.ts';
import { notMade } from './listing.ts';
import { Lookout } from './lookout.ts';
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

// value: what the records and the files of the guests say of the machines now: each one's name, whether it is made,
// and the identity and the lock of its guest. None when no guest can be told, by a hypervisor that keeps no such file.
async function marksOf(host: Host, context: Context): Promise<string | undefined> {
    const opened = await host.open(context);
    const [records] = await host.book.list(context);
    const marks: (readonly [string, string, string, string | undefined])[] = [];
    for (const { document: one } of records) {
        const stamp = await opened.stamp?.(context, one.id).catch(() => undefined);
        marks.push([one.id, one.name, one.system, stamp]);
    }
    return marks.some((mark) => mark[3] !== undefined) ? JSON.stringify(marks) : undefined;
}

// invariant: all watches on one host capture the same signal until an act, or a guest seen changed outside, replaces it
// and wakes every waiter.
export function observing(host: Host) {
    let change = new AbortController();
    const signal = (): AbortSignal => change.signal;
    const wake = (): void => {
        const previous = change;
        change = new AbortController();
        previous.abort();
    };
    const lookout = new Lookout(async (context) => await marksOf(host, context), wake);
    return {
        looks: new Looks(host),
        outside: lookout.follow,
        signal,
        wake,
        watch: async (context: Context, changed: () => Promise<boolean>, since = signal()) => {
            if (context.signal.aborted) {
                return;
            }
            await host.open(context);
            const leave = lookout.follow(() => undefined);
            try {
                await watched(context, changed, undefined, {
                    changes: signal,
                    since,
                    tells: lookout.tells,
                });
            } finally {
                leave();
            }
        },
    };
}
