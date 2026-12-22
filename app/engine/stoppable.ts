import { stopOf, takesStop, withCancel, withStop } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Operations } from './registry.ts';

// value: the context an operation runs in, and its cancel, which says it is a person's stop before it ends the context.
export function cancelling(parent: Context): readonly [Context, () => void, () => void] {
    const [stoppable, stop] = withStop(parent);
    const [own, end] = withCancel(stoppable);
    return [
        own,
        () => {
            stop();
            end();
        },
        end,
    ];
}

// invariant: a stop asked of the act by whoever asked it, a far Mac among them, is the cancel of its operation: one that
// cannot be cancelled now runs to its end, and does not say it takes the stop.
export function stoppedBy(context: Context, registry: Operations, id: string): () => void {
    const asked = stopOf(context);
    const cancel = (): void => {
        try {
            registry.cancel(id);
            takesStop(context);
        } catch {
            return;
        }
    };
    asked?.addEventListener('abort', cancel, { once: true });
    if (asked?.aborted === true) {
        cancel();
    }
    return () => {
        asked?.removeEventListener('abort', cancel);
    };
}
