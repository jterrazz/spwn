import {
    operationsCancelOf,
    operationsFollowOf,
    operationsListOf,
    operationsWatchOf,
    unknownOperation,
} from '@spwn/core/engine/engine/contract/operations';
import { macOnly } from '@spwn/core/engine/engine/contract/scoped';
import type { Gated } from '@spwn/core/engine/engine/contract/scoped';
import { bind, bindFollow, bindWatch } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { calledBy } from '@spwn/core/kernel/call/caller';
import { spelledOf } from '@spwn/core/kernel/call/spelled';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { aborted } from './bounded.ts';
import { cancelIn } from './cancelling.ts';
import { unended } from './registry.ts';
import type { Operation, Operations } from './registry.ts';

// value: what stands before the calls of an engine handed no gate: every call of a machine is refused.
export const closed: Gated = (handler, _tell, refused) => ({
    invoke: async (context, raw, each) => {
        if (calledBy(context) !== undefined) {
            const why = macOnly.of(spelledOf(handler.meta().name));
            await refused?.(context, handler.meta(), raw, why);
            throw why;
        }
        return await handler.invoke(context, raw, each);
    },
    meta: () => handler.meta(),
});

// invariant: a machine is shown what it began, and after a restart of the engine nothing.
function shownTo(registry: Operations, context: Context): (one: Operation) => boolean {
    const caller = calledBy(context);
    return (one) => caller === undefined || registry.asker(one.id) === caller.creation;
}

function found(registry: Operations, context: Context, id: string): Operation {
    const one = registry.find(id);
    if (!shownTo(registry, context)(one)) {
        throw unknownOperation.of(id);
    }
    return one;
}

// value: the follow of one operation: where it stands, then each change, until it ended or its asker let go.
async function followed(
    registry: Operations,
    context: Context,
    id: string,
    each: (operation: Operation) => void,
): Promise<void> {
    const one = found(registry, context, id);
    each(one);
    if (!unended.has(one.state)) {
        return;
    }
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const unwatch = registry.watched((changed) => {
        if (changed.id !== one.id) {
            return;
        }
        each(changed);
        if (!unended.has(changed.state)) {
            resolve(undefined);
        }
    });
    await Promise.race([promise, aborted(context.signal)]);
    unwatch();
}

// value: the four calls of the operations: the list, the watch of every change, the follow of one until it ended, and
// the cancel, which asks a plain yes.
export function operationsCalls(registry: Operations): readonly Handler[] {
    const cancel = cancelIn(registry);
    return [
        bind(
            operationsListOf,
            async (context) =>
                await Promise.resolve({
                    operations: registry.list().filter(shownTo(registry, context)),
                }),
        ),
        bindWatch(operationsWatchOf, async (context, _input, each) => {
            const shown = shownTo(registry, context);
            const told = (one: Operation): void => {
                if (shown(one)) {
                    each(one);
                }
            };
            const unwatch = registry.watched(told);
            for (const one of registry.list()) {
                told(one);
            }
            await aborted(context.signal);
            unwatch();
        }),
        bindFollow(operationsFollowOf, async (context, input, each) => {
            await followed(registry, context, input.id, each);
        }),
        bind(operationsCancelOf, async (context, input) => {
            found(registry, context, input.id);
            return await cancel(context, input);
        }),
    ];
}
