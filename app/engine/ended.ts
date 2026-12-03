import { isPanic } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

// value: what is handed every act that ended: the name of its call, how long it ran in milliseconds once it ran
// alone, and what it ended on, none when it answered.
export type Ended = (name: string, took: number, error: unknown) => void;

// value: what keeps a line of the journal for an act that ended, by the name of its call and what it ended on.
export type Keep = (context: Context, name: string, error: unknown) => Promise<void>;

// value: what the engine does with every act that ended: the clock it is timed on, none reading the log's, what is
// handed it, and what keeps its line of the journal, none handing or keeping nothing.
export type Acts = {
    readonly clock?: (() => number) | undefined;
    readonly ended?: Ended | undefined;
    readonly keep?: Keep | undefined;
};

// invariant: what is handed an act that ended never changes what the act answers, and a thrown value no code threw
// on purpose, which may hold anything the act held, is handed to nothing: it passes on to the one place that serves
// calls, which answers it as broken.
function handing(error: unknown, hand: (error: unknown) => void): void {
    if (error !== undefined && isPanic(error)) {
        return;
    }
    try {
        hand(error);
    } catch {
        return;
    }
}

// invariant: an act is timed from the moment it runs alone to its end, never while it waits for the call before it,
// and what it ended on is handed by its declared name, whatever it answered.
export function timed(handler: Handler, ended: Ended, clock: () => number): Handler {
    return {
        invoke: async (context, input, each) => {
            const began = clock();
            const { name } = handler.meta();
            try {
                const out = await handler.invoke(context, input, each);
                handing(undefined, () => {
                    ended(name, clock() - began, undefined);
                });
                return out;
            } catch (error) {
                handing(error, (failure) => {
                    ended(name, clock() - began, failure);
                });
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

async function journal(keep: Keep, context: Context, name: string, error: unknown): Promise<void> {
    if (error !== undefined && isPanic(error)) {
        return;
    }
    try {
        await keep(unended(context), name, error);
    } catch {
        return;
    }
}

// invariant: an act is a call that asks for the word before it runs. Each one that ended keeps one line of the
// journal, by its declared name and what it ended on, once the engine is free for the next call, in a context its
// asker going never ends; the answer is the act's, whether the line was kept or not.
export function journaled(handler: Handler, keep: Keep): Handler {
    return {
        invoke: async (context, input, each) => {
            const { name } = handler.meta();
            let out: unknown;
            try {
                out = await handler.invoke(context, input, each);
            } catch (error) {
                await journal(keep, context, name, error);
                throw error;
            }
            await journal(keep, context, name, undefined);
            return out;
        },
        meta: () => handler.meta(),
    };
}
