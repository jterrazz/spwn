import { long } from '@spwn/core/engine/engine/contract/notices';
import { asksFor, isPanic, isPlanning } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { value } from '@spwn/core/kernel/confirmation/context';

import { isTold } from './told.ts';

// value: what is handed every act that ended: the name of its call, how long it ran in milliseconds once it ran
// alone, and what it ended on, none when it answered.
export type Ended = (name: string, took: number, error: unknown) => void;

// invariant: what is handed an act that ended never changes what the act answers, and a thrown value no code threw
// on purpose, which may hold anything the act held, is handed to nothing: it passes on to the one place that serves
// calls, which answers it as broken.
export function handing(hand: () => void): void {
    try {
        hand();
    } catch {
        return;
    }
}

// invariant: an act is timed from the moment it runs alone to its end, never while it waits for the call before it,
// and its journal keeps that time. An act that ran `long` or longer is handed whether it asked a word or not, and a
// shorter one only when its input is covered by its confirmation; a plan, which changes nothing, never is, nor one
// whose end another act tells (`told.ts`). An act that tells the end of another adds the time that one is `owed`.
export const timing = Symbol('timing');

export class Timing {
    took = 0;
}

export function timed(
    handler: Handler,
    ended: Ended | undefined,
    clock: () => number,
    owed: (name: string, input: string) => number = () => 0,
): Handler {
    return {
        invoke: async (context, input, each) => {
            const began = clock();
            const meta = handler.meta();
            const finish = (error: unknown): void => {
                const ran = clock() - began;
                const held = value(context, timing);
                if (held instanceof Timing) {
                    held.took = Math.max(0, Math.round(ran));
                }
                if (isPlanning(context) || isTold(context, ran)) {
                    return;
                }
                const took = ran + owed(meta.name, input);
                if (took >= long || (meta.confirms && asksFor(meta, input))) {
                    ended?.(meta.name, took, error);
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
