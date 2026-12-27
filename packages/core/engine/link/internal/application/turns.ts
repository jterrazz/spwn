// invariant: what is done under one key is done in the order it came, one at a time, however long each takes, so a stop
// read behind the call it stops always finds it begun.
export class Turns {
    readonly #last = new Map<string, Promise<undefined>>();

    async next<T>(key: string, work: () => Promise<T>): Promise<T> {
        const before = this.#last.get(key);
        const done = Promise.withResolvers<undefined>();
        this.#last.set(key, done.promise);
        await before;
        try {
            return await work();
        } finally {
            done.resolve(undefined);
            if (this.#last.get(key) === done.promise) {
                this.#last.delete(key);
            }
        }
    }
}
