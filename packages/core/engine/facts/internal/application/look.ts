import { background } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';

// value: what has a context share one look at the machines.
export type Looking = (context: Context) => Context;

// value: how long, in milliseconds, a read that begins shares the look of the one before it: those that one act makes
// begin together.
const together = 100;

// value: the look at the machines the reads of the table share.
export class Look {
    readonly #looking: Looking;
    readonly #now: () => number;
    #held: undefined | { readonly at: number; readonly look: Context };

    constructor(looking: Looking, now: () => number) {
        this.#looking = looking;
        this.#now = now;
    }

    // invariant: a read handed a shared look takes nothing else of another's context.
    within(context: Context): Context {
        const now = this.#now();
        const age = now - (this.#held?.at ?? 0);
        if (this.#held === undefined || age < 0 || age > together) {
            this.#held = { at: now, look: this.#looking(background()) };
        }
        return { ...context, values: new Map([...context.values, ...this.#held.look.values]) };
    }

    // invariant: a read begun after an act never shares a look taken before it.
    drop(): void {
        this.#held = undefined;
    }
}
