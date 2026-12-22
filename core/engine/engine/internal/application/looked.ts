import type { Handler } from '../../../../kernel/call/call.ts';
import { isPlanning } from '../../../../kernel/call/planning.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';

// value: a context that shares one look at the machines, or, told not to, one that looks each time.
export type Looking = (context: Context, shared?: boolean) => Context;

// invariant: a call that changes nothing, a plan of an act among them, looks at the machines once, however many parts
// it asks; an act and a call that goes on answering look each time, one asked from inside a read too.
export function looked(handler: Handler, looking: Looking | undefined): Handler {
    if (looking === undefined) {
        return handler;
    }
    return {
        invoke: async (context, raw, each) => {
            const { acts, confirms, follows, plans, watch } = handler.meta();
            const reads = !acts && !confirms && !plans;
            const once = !follows && !watch && (reads || isPlanning(context));
            return await handler.invoke(looking(context, once), raw, each);
        },
        meta: () => handler.meta(),
    };
}
