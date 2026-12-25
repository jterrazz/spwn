// value: lets everything that waits on nothing but a promise go on.
export async function settled(): Promise<void> {
    await new Promise<void>((resolve) => {
        setImmediate(resolve);
    });
}

// value: a clock the proof moves: `at` is the wall clock, which may jump as it does over a sleep, and the timers wait
// for the time that passed alone, as those of a Mac do.
export class Clock {
    at = 1_000_000;
    #passed = 0;
    readonly #timers = new Map<symbol, { readonly done: () => void; readonly due: number }>();

    readonly after = (ms: number, done: () => void): (() => void) => {
        const key = Symbol('timer');
        this.#timers.set(key, { done, due: this.#passed + ms });
        return () => {
            this.#timers.delete(key);
        };
    };

    readonly now = (): number => this.at;

    waiting(): number {
        return this.#timers.size;
    }

    async pass(ms: number): Promise<void> {
        const end = this.#passed + ms;
        for (;;) {
            await settled();
            const next = [...this.#timers]
                .filter(([, { due }]) => due <= end)
                .toSorted(([, one], [, other]) => one.due - other.due)
                .at(0);
            if (next === undefined) {
                break;
            }
            const [key, { done, due }] = next;
            this.#timers.delete(key);
            this.at += due - this.#passed;
            this.#passed = due;
            done();
        }
        this.at += end - this.#passed;
        this.#passed = end;
        await settled();
    }
}
