import type { Handler } from '../../../../kernel/call/call.ts';
import { isPlanning } from '../../../../kernel/call/meta.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';

// invariant: a call that changes nothing, a plan of an act among them, looks at the machines once, however many parts
// it asks; an act and a call that goes on answering look each time.
export function looked(
    handler: Handler,
    looking: ((context: Context) => Context) | undefined,
): Handler {
    if (looking === undefined) {
        return handler;
    }
    return {
        invoke: async (context, raw, each) => {
            const { acts, confirms, follows, plans, watch } = handler.meta();
            const reads = !acts && !confirms && !plans;
            const once = !follows && !watch && (reads || isPlanning(context));
            return await handler.invoke(once ? looking(context) : context, raw, each);
        },
        meta: () => handler.meta(),
    };
}
