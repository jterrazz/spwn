// value: the changes of each machine, one after the other.
export class Turns {
    readonly #last = new Map<string, Promise<void>>();

    // invariant: one change at a time per machine, whoever asks it, so the value a review read is still the one kept
    // from its check to the write.
    async alone<T>(machine: string, change: () => Promise<T>): Promise<T> {
        const before = this.#last.get(machine);
        const turn = Promise.withResolvers<undefined>();
        this.#last.set(machine, turn.promise);
        try {
            await before;
            return await change();
        } finally {
            if (this.#last.get(machine) === turn.promise) {
                this.#last.delete(machine);
            }
            turn.resolve(undefined);
        }
    }
}
