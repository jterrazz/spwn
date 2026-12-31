import type { Holder } from '../domain/holders.ts';

// value: a start that waits for room: what it needs, whether it lets every other one pass, and whether it runs macOS.
export type Waiter = {
    readonly last: boolean;
    readonly mac: boolean;
    place: Holder;
};

// value: the machines Spwn is starting, stopping or deleting now, each by its id: what such a machine answers says
// nothing of the machine it becomes. Those that start or restart hold their memory meanwhile, and the starts that wait
// for room stand in line here, so every way to start a machine of this host counts the same ones.
export class Moves {
    readonly #held = new Map<string, number>();
    readonly #starting = new Map<string, Holder>();
    #line: readonly Waiter[] = [];
    #changed = Promise.withResolvers<undefined>();
    // value: how many times a start took or gave back its room, which says that one did since a reading began.
    turned = 0;

    // value: says that a machine begins to move, and answers what says that it no longer does.
    begin(id: string): () => void {
        this.#held.set(id, (this.#held.get(id) ?? 0) + 1);
        return () => {
            const left = (this.#held.get(id) ?? 1) - 1;
            if (left > 0) {
                this.#held.set(id, left);
            } else {
                this.#held.delete(id);
            }
            this.#wake();
        };
    }

    has(id: string): boolean {
        return this.#held.has(id);
    }

    // value: a machine that moves and holds its room, until what is answered is called.
    hold(place: Holder): () => void {
        const over = this.begin(place.id);
        this.#starting.set(place.id, place);
        this.turned += 1;
        return () => {
            this.#starting.delete(place.id);
            this.turned += 1;
            over();
        };
    }

    starting(): readonly Holder[] {
        return [...this.#starting.values()];
    }

    // value: a start put in line, and what takes it out.
    queue(waiter: Waiter): () => void {
        this.#line = [...this.#line, waiter];
        return () => {
            this.#line = this.#line.filter((one) => one !== waiter);
            this.#wake();
        };
    }

    // invariant: the starts in line go in the order they came, those told to go last after every other one.
    ahead(waiter: Waiter): readonly Waiter[] {
        const line = [
            ...this.#line.filter((one) => !one.last),
            ...this.#line.filter((one) => one.last),
        ];
        return line.slice(0, line.indexOf(waiter));
    }

    // value: ends the next time a machine ends its move or a start leaves the line.
    async changed(): Promise<void> {
        await this.#changed.promise;
    }

    #wake(): void {
        const { resolve } = this.#changed;
        this.#changed = Promise.withResolvers<undefined>();
        resolve(undefined);
    }
}
