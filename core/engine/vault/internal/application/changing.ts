import { steppingOf } from '../../../../kernel/call/stepping.ts';
import type { Step } from '../../../../kernel/call/stepping.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';

// value: the order of what changes the vault and of what a start reads of it.
// invariant: one change of the vault at a time: a value is kept, the book read and written, with none between, and no
// start is handed a secret in the middle of one. Starts are handed theirs side by side, none waiting for another's guest.
export class Changing {
    // value: how many waits are open, for the owner, for a guest or for the change before.
    #asked = 0;
    #changing: Promise<unknown> = Promise.resolve();
    #handed: Promise<unknown> = Promise.resolve();
    // value: settled once a change waits, and made anew when none does.
    #question = Promise.withResolvers<false>();

    // invariant: a change waits for what came before it as it waits for an answer, lending the engine's turn, so no start
    // that holds the turn waits for a change that waits for the turn.
    async alone<T>(context: Context, step: () => Promise<T>): Promise<T> {
        const before = Promise.allSettled([this.#changing, this.#handed]);
        const { promise, resolve } = Promise.withResolvers<undefined>();
        this.#changing = promise;
        try {
            await this.asking(context, async () => await before);
            return await step();
        } finally {
            resolve(undefined);
        }
    }

    // invariant: a wait for the owner, or for a guest, lends the engine's turn, and is over for whoever asks `question`
    // only once the turn is taken back.
    async asking<T>(context: Context, step: Step<T>): Promise<T> {
        this.#asked += 1;
        this.#question.resolve(false);
        try {
            return await steppingOf(context)(step);
        } finally {
            this.#asked -= 1;
            if (this.#asked === 0) {
                this.#question = Promise.withResolvers();
            }
        }
    }

    // value: what a start is handed once no change is under way; nothing yet where that change waits, and it goes on after.
    async handing<T>(step: () => Promise<T>): Promise<T | undefined> {
        const before = this.#changing;
        const begun = Promise.withResolvers<true>();
        const handed = (async (): Promise<T> => {
            await before;
            begun.resolve(true);
            return await step();
        })();
        this.#handed = Promise.allSettled([this.#handed, handed]);
        const next = await Promise.race([begun.promise, this.#question.promise]);
        return next ? await handed : undefined;
    }
}
