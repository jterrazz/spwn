// value: the machines Spwn is starting, stopping or deleting now, each by its id: what such a machine answers says
// nothing of the machine it becomes.
export class Moves {
    readonly #held = new Map<string, number>();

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
        };
    }

    has(id: string): boolean {
        return this.#held.has(id);
    }
}
