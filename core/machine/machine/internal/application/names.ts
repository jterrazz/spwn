import { phased, phasedOn } from '../../../../kernel/command/phased.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';

// invariant: the names are checked and taken one act at a time: a create or a rename reads the fleet and writes its
// name in one step, so two acts never both find one name free. A leaf: nothing waits for another lock in it.
export class Names {
    #last: Promise<undefined> = Promise.resolve(undefined);

    async one<T>(work: () => Promise<T>): Promise<T> {
        const before = this.#last;
        const { promise, resolve } = Promise.withResolvers<undefined>();
        this.#last = promise;
        await before;
        try {
            return await work();
        } finally {
            resolve(undefined);
        }
    }

    // invariant: a make holds the names for its claim alone, inside the claim its engine stages, and checks them
    // again under them before the claim writes its name (plan amendment 174).
    claimedOn(context: Context, check: () => Promise<void>): Context {
        const phases = phased(context);
        return phasedOn(context, {
            ...phases,
            claimed: async (work) =>
                await phases.claimed(
                    async () =>
                        await this.one(async () => {
                            await check();
                            return await work();
                        }),
                ),
        });
    }
}
