// invariant: one work at a time, in the order they ask, whatever one ends on. A leaf: nothing waits for another lock in
// it.
export class Ordered {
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
