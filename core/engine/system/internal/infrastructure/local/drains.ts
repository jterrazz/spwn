// value: whoever waits for a connection to hold nothing of what was written to it, told once it holds nothing, or once
// it is cut.
export class Drains {
    readonly #waits: (() => void)[] = [];

    async until(empty: boolean): Promise<void> {
        if (!empty) {
            await new Promise<void>((resolve) => {
                this.#waits.push(resolve);
            });
        }
    }

    told(): void {
        for (const told of this.#waits.splice(0)) {
            told();
        }
    }
}
