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
}
