// value: the changes of the tables of the ports, run one at a time.
export class Alone {
    #held: Promise<void> = Promise.resolve();

    // invariant: one change of a table at a time: each waits for the one before it, whatever it answered.
    async run<T>(change: () => Promise<T>): Promise<T> {
        const before = this.#held;
        const turn = Promise.withResolvers<undefined>();
        this.#held = turn.promise;
        try {
            await before;
            return await change();
        } finally {
            turn.resolve(undefined);
        }
    }
}
