import { readTimeout } from '@spwn/core/engine/engine/contract';
import type { Handler, Meta } from '@spwn/core/kernel/call/call';
import { withCancel } from '@spwn/core/kernel/confirmation/context';
import { counting } from '@spwn/core/kernel/confirmation/counting';

import { within } from './bounded.ts';
import type { Bound } from './bounded.ts';

// invariant: a call marked `reads` acts on nothing, asks no word and answers no plan, as `metaOf` derives the three.
export function reads(meta: Meta): boolean {
    return !meta.acts && !meta.confirms && !meta.plans;
}

// invariant: a read runs beside the call that holds the engine, and one that passes its bound is cancelled and refused
// `engine.read-timeout` by its name, its bound and what it was waiting for.
export function beside(
    handler: Handler,
    one: { readonly beside: <T>(work: () => Promise<T>) => Promise<T> },
    bound: Bound | undefined,
): Handler {
    return {
        invoke: async (context, input, each) =>
            await one.beside(async () => {
                if (bound === undefined) {
                    return await handler.invoke(context, input, each);
                }
                const [counted, waits] = counting(context);
                const [asking, cancel] = withCancel(counted);
                const work = handler.invoke(asking, input, each);
                if (!(await within(work, bound))) {
                    const waitsFor = waits();
                    cancel();
                    throw readTimeout.of(
                        `${handler.meta().name} after ${String(bound.grace)} ms${waitsFor === '' ? '' : `: ${waitsFor}`}`,
                    );
                }
                return await work;
            }),
        meta: () => handler.meta(),
    };
}
