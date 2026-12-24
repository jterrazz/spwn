import { isPlanning } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';

import type { One } from './guarded.ts';

// invariant: a call asked for its plan changes nothing, so it takes no key and waits for no act: it answers beside them
// as a read does, for as long as its reads take.
export function foreseen(planned: Handler, acting: Handler, one: Pick<One, 'beside'>): Handler {
    return {
        invoke: async (context, input, each) =>
            isPlanning(context)
                ? await one.beside(async () => await planned.invoke(context, input, each))
                : await acting.invoke(context, input, each),
        meta: () => acting.meta(),
    };
}
