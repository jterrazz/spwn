// invariant: the work an event of ssh or of a listener starts is held here and awaited by the code that owns the
// connection, so no promise of the door floats (I-23): what started settles before its owner says it ended.
export class Started {
    readonly #all = new Set<Promise<void>>();

    hold(work: Promise<void>): void {
        this.#all.add(work);
    }

    async settled(): Promise<void> {
        await Promise.allSettled(this.#all);
    }
}
