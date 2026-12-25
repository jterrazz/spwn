import type { Handler } from '@spwn/core/kernel/call/call';
import { progressingOn } from '@spwn/core/kernel/call/progress';
import type { Progress } from '@spwn/core/kernel/call/progress';
import { value, withValue } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Operations } from './registry.ts';

// value: the key of an operation's context that holds what marks it running, once its keys are taken.
const runningKey = Symbol('running');

class Running {
    readonly claimed: (id: string) => void;
    readonly id: string;
    readonly mark: () => void;

    constructor(
        id: string,
        marks: { readonly claimed: (id: string) => void; readonly mark: () => void },
    ) {
        this.id = id;
        this.mark = marks.mark;
        this.claimed = marks.claimed;
    }
}

// value: the id of the operation this context runs, none for an act that is no operation.
export function operationOf(context: Context): string | undefined {
    const held = value(context, runningKey);
    return held instanceof Running ? held.id : undefined;
}

// value: what tells the operation this context runs the id its claim took, which acks it with that id as its target;
// nothing for an act that is no operation.
export function claimedOf(context: Context): (id: string) => void {
    const held = value(context, runningKey);
    return held instanceof Running ? held.claimed : () => undefined;
}

// invariant: an operation runs once its keys are taken: the handler this wraps, placed inside the one that takes them,
// marks it running before it runs; one whose context ended while it waited was refused by the wait, and never gets here.
export function started(handler: Handler): Handler {
    return {
        invoke: async (context, input, each) => {
            const held = value(context, runningKey);
            if (held instanceof Running) {
                held.mark();
            }
            return await handler.invoke(context, input, each);
        },
        meta: () => handler.meta(),
    };
}

// value: the context the work of the operation of that id runs in: what marks it running once its keys are taken, while
// it `marks` (a make registered before its claim stays queued until its claim named it), and its progress, told through
// the registry.
export function runningIn(
    own: Context,
    registry: Operations,
    begun: {
        readonly claimed: (id: string) => void;
        readonly id: string;
        readonly marks: () => boolean;
    },
): Context {
    const { id } = begun;
    const progress: Progress = {
        measure: (measure) => {
            registry.measured(id, measure);
        },
        part: (name) => {
            registry.parted(id, name);
        },
        show: (shown) => {
            registry.shown(id, shown);
        },
        step: (name) => {
            registry.stepped(id, name);
        },
    };
    const marked = withValue(
        own,
        runningKey,
        new Running(id, {
            claimed: begun.claimed,
            mark: () => {
                if (begun.marks()) {
                    registry.running(id);
                }
            },
        }),
    );
    return progressingOn(marked, progress);
}
