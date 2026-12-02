import type { Waiter } from './clock.ts';

// invariant: a pipe hands its bytes to its reader in the order they were written, and its end once every writer let
// it go and every byte was read; what a modelled program says is bounded by the input a case hands it, so a writer
// never waits. Who waits on a pipe is parked while it waits and woken the moment it is handed what it waits for.
export class Pipe {
    readonly #chunks: Uint8Array[] = [];
    #reading: ((chunk: Uint8Array | undefined) => void) | undefined;
    #writers: number;

    constructor(writers: number) {
        this.#writers = writers;
    }

    closed(): void {
        if (this.#writers === 0) {
            return;
        }
        this.#writers -= 1;
        if (this.#writers === 0 && this.#chunks.length === 0) {
            this.#hand(undefined);
        }
    }

    put(bytes: Uint8Array): void {
        if (bytes.length === 0) {
            return;
        }
        if (this.#reading === undefined) {
            this.#chunks.push(Uint8Array.from(bytes));
        } else {
            this.#hand(Uint8Array.from(bytes));
        }
    }

    async read(waiter: Waiter): Promise<Uint8Array | undefined> {
        const chunk = this.#chunks.shift();
        if (chunk !== undefined) {
            return chunk;
        }
        if (this.#writers === 0) {
            return undefined;
        }
        return await new Promise((resolve) => {
            this.#reading = (handed) => {
                waiter.woken();
                resolve(handed);
            };
            waiter.parked();
        });
    }

    #hand(chunk: Uint8Array | undefined): void {
        const reading = this.#reading;
        this.#reading = undefined;
        reading?.(chunk);
    }
}
