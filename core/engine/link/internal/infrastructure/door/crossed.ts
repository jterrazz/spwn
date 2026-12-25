// value: how many bytes cross a connection between two collections.
const between = 16 * 1024 * 1024;

// invariant: a long copy takes no more memory as it goes. The ssh of this link makes each packet anew, and a read of a
// disk each part, all of it outside the heap the runtime watches: it collects hundreds of megabytes too late, and gives
// none back to the system. So each connection counts what crosses it, both ways, and collects each `between`. Only a
// collection at once gives the memory back: one asked for later leaves it with this program.
export class Crossed {
    readonly #collect: () => void;
    #since = 0;

    constructor(
        collect: () => void = () => {
            Bun.gc(true);
        },
    ) {
        this.#collect = collect;
    }

    add(bytes: number): void {
        this.#since += bytes;
        if (this.#since >= between) {
            this.#since = 0;
            this.#collect();
        }
    }
}
