// value: the most bytes kept, about a hundred times what the files of a large fleet weigh.
const room = 16 * 1_048_576;

// invariant: the bytes of the objects a clone was asked, each kept once they were found to be what their name says: a
// name is the sum of its bytes, so what it names never changes. Past the room, all are let go and read again.
export class Blobs {
    readonly #of = new Map<string, Uint8Array>();
    #held = 0;

    of(object: string): Uint8Array | undefined {
        return this.#of.get(object)?.slice();
    }

    keep(object: string, bytes: Uint8Array): void {
        if (this.#of.has(object) || bytes.length > room) {
            return;
        }
        if (this.#held + bytes.length > room) {
            this.#of.clear();
            this.#held = 0;
        }
        this.#of.set(object, bytes.slice());
        this.#held += bytes.length;
    }
}
