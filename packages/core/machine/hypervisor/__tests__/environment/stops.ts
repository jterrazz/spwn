// invariant: Each held stop waits until its matching release, even if the release comes first.
export class Stops {
    readonly #stops: PromiseWithResolvers<undefined>[] = [];
    readonly #held: PromiseWithResolvers<undefined>[] = [];

    hold(stops: number): void {
        for (let held = 0; held < stops; held += 1) {
            const gate = Promise.withResolvers<undefined>();
            this.#stops.push(gate);
            this.#held.push(gate);
        }
    }

    release(): void {
        this.#held.shift()?.resolve(undefined);
    }

    async next(): Promise<void> {
        await (this.#stops.shift()?.promise ?? Promise.resolve());
    }
}
