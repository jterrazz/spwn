import { asksFor, isPanic, isPlanning } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import {
    recordedTarget,
    recording,
    recordTarget,
    value,
    withValue,
} from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { within } from './bounded.ts';
import type { Bound } from './bounded.ts';
import { given } from './held.ts';
import { naming, ofSeveral } from './naming.ts';

// value: what is handed every act that ended: the name of its call, how long it ran in milliseconds once it ran
// alone, and what it ended on, none when it answered.
export type Ended = (name: string, took: number, error: unknown) => void;

// value: what keeps a line of the journal for an act that ended, by the name of its call and what it ended on.
export type Keep = (
    context: Context,
    name: string,
    error: unknown,
    detail?: { readonly actor: 'need-fix' | 'you'; readonly took: number },
) => Promise<void>;

// value: what the engine does with every act that ended: the clock it is timed on, none reading the log's, what is
// handed it, and what keeps its line of the journal, none handing or keeping nothing.
export type Acts = {
    readonly clock?: (() => number) | undefined;
    readonly ended?: Ended | undefined;
    readonly keep?: Keep | undefined;
    // value: a word of a call's input as its person typed it, for the log; none says each as it came.
    readonly typed?: ((word: string) => string) | undefined;
    // value: what is told of an act whose line may be missing from the journal, and whether the act ended well.
    readonly unwritten?: ((name: string, done: boolean) => void) | undefined;
};

// invariant: what is handed an act that ended never changes what the act answers, and a thrown value no code threw
// on purpose, which may hold anything the act held, is handed to nothing: it passes on to the one place that serves
// calls, which answers it as broken.
function handing(hand: () => void): void {
    try {
        hand();
    } catch {
        return;
    }
}

// invariant: an act is timed from the moment it runs alone to its end, never while it waits for the call before it,
// and its journal keeps that time. Only an input covered by the call's confirmation wakes notices.
const timing = Symbol('timing');

class Timing {
    took = 0;
}

export function timed(handler: Handler, ended: Ended | undefined, clock: () => number): Handler {
    return {
        invoke: async (context, input, each) => {
            const began = clock();
            const meta = handler.meta();
            const finish = (error: unknown): void => {
                const took = clock() - began;
                const held = value(context, timing);
                if (held instanceof Timing) {
                    held.took = Math.max(0, Math.round(took));
                }
                if (ended !== undefined && asksFor(meta, input)) {
                    ended(meta.name, took, error);
                }
            };
            try {
                const out = await handler.invoke(context, input, each);
                handing(() => {
                    finish(undefined);
                });
                return out;
            } catch (error) {
                if (!isPanic(error)) {
                    handing(() => {
                        finish(error);
                    });
                }
                throw error;
            }
        },
        meta: () => handler.meta(),
    };
}

// value: a context with the values of the one it is handed, which no end of that one ends.
function unended(context: Context): Context {
    return { signal: new AbortController().signal, values: context.values };
}

// value: what keeps the journal, the grace it is given, none waiting for it whole, and what is told of an act whose
// line was not kept: refused, or not kept within the grace it names. `done` says the act itself ended well.
export type Journal = {
    readonly bound?: Bound | undefined;
    readonly keep: Keep;
    readonly lost: (name: string, how: { readonly done: boolean; readonly grace?: number }) => void;
};

// invariant: the line of the journal is waited for no longer than the grace: past it, or refused, the act answers as it
// ended, and the engine is told the line was not kept, by the act's name alone, once. What the journal lost is never
// said as the act's failure, which would have it asked again.
async function journal(
    kept: Journal,
    context: Context,
    name: string,
    error: unknown,
): Promise<void> {
    const done = error === undefined;
    let told = false;
    const lost = (grace?: number): void => {
        if (!told) {
            told = true;
            handing(() => {
                kept.lost(name, grace === undefined ? { done } : { done, grace });
            });
        }
    };
    const keeping = async (): Promise<void> => {
        try {
            const held = value(context, timing);
            await kept.keep(unended(context), name, error, {
                actor: name === 'needs.fix' ? 'need-fix' : 'you',
                took: held instanceof Timing ? held.took : 0,
            });
        } catch {
            lost();
        }
    };
    if (!(await within(keeping(), kept.bound)) && kept.bound !== undefined) {
        lost(kept.bound.grace);
    }
}

// invariant: an act that ended well and named no machine itself is about the one its words name, so its line is never
// silent about which; one refused may have named what is no machine, and one of a secret says its own.
function about(context: Context, name: string, input: string): void {
    const [only, ...others] = naming[name]?.(given(input)) ?? [];
    if (only !== undefined && others.length === 0 && recordedTarget(context) === undefined) {
        recordTarget(context, name, only);
    }
}

// invariant: an act is a call `lined.ts` keeps a line of. Each one that ended keeps one line of the
// journal, by its declared name and what it ended on, once the engine is free for the next call, in a context its
// asker going never ends; the answer is the act's, whether the line was kept or not, and waits for the journal no
// longer than the grace it is handed.
export function journaled(handler: Handler, kept: Journal): Handler {
    return {
        invoke: async (parent, input, each) => {
            if (isPlanning(parent)) {
                return await handler.invoke(parent, input, each);
            }
            const { name, secret } = handler.meta();
            const several = ofSeveral(name, given(input));
            const act = recording(parent, several ? undefined : name, secret);
            const context = withValue(act, timing, new Timing());
            let out: unknown;
            try {
                out = await handler.invoke(context, input, each);
            } catch (error) {
                if (!isPanic(error)) {
                    await journal(kept, context, name, error);
                }
                throw error;
            }
            if (secret !== true) {
                about(context, name, input);
            }
            await journal(kept, context, name, undefined);
            return out;
        },
        meta: () => handler.meta(),
    };
}
