import type { Meta } from '@spwn/core/kernel/call/call';
import { halts } from '@spwn/core/kernel/call/halts';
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

// value: whether the registry took the cancel of an operation: one that ended, or that cannot be cancelled, refuses it.
function cancelledIn(registry: Operations, id: string): boolean {
    try {
        registry.cancel(id);
        return true;
    } catch {
        return false;
    }
}

// invariant: a stop asked of the act by whoever asked it, a far Mac among them, is the cancel of its operation: one that
// cannot be cancelled now runs to its end, and does not say it takes the stop.
function stoppedBy(context: Context, registry: Operations, id: string): () => void {
    const asked = stopOf(context);
    const cancel = (): void => {
        if (cancelledIn(registry, id)) {
            takesStop(context);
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

// invariant: the person who attends an act that halts goes when the context of its call ends, which is the cancel of its
// operation, queued or running. The engine's end is no such going: it ends its operations itself, as interrupted.
function leftBy(
    context: Context,
    registry: Operations,
    asked: { readonly engine: Context; readonly id: string },
): () => void {
    const left = (): void => {
        if (!asked.engine.signal.aborted) {
            cancelledIn(registry, asked.id);
        }
    };
    context.signal.addEventListener('abort', left, { once: true });
    if (context.signal.aborted) {
        left();
    }
    return () => {
        context.signal.removeEventListener('abort', left);
    };
}

// value: what ends an operation by the word of whoever asked it: a stop of any act, and the going of the person who
// attends one that halts.
export function endedBy(
    context: Context,
    registry: Operations,
    asked: {
        readonly engine: Context;
        readonly id: string;
        readonly input: string;
        readonly meta: Meta;
    },
): () => void {
    const heard = stoppedBy(context, registry, asked.id);
    const gone = halts(asked.meta, asked.input) ? leftBy(context, registry, asked) : undefined;
    return () => {
        heard();
        gone?.();
    };
}
