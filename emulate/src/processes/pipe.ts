import type { Waiter } from './clock.ts';
import { unproven } from './table.ts';

// value: how many bytes a pipe holds before its writer waits for its reader, as Linux's default pipe holds.
export const capacity = 65_536;

// invariant: a pipe hands its bytes to its reader in the order they were written, and its end once every writer let
// it go and every byte was read; a writer that may wait waits while the pipe holds more than it can, until the reader
// reads, so a program that says more than is read stops saying; the runtime's own writer, the input it buffers, never
// waits. A reader gone takes every byte that waits away, and a word written after it went, or while it went, is
// refused: the real kernel ends that writer by SIGPIPE on Linux and has it fail on macOS, which no case proves. Who
// waits on a pipe is parked while it waits and woken the moment it is handed what it waits for.
export class Pipe {
    readonly #chunks: Uint8Array[] = [];
    #held = 0;
    #reading: ((chunk: Uint8Array | undefined) => void) | undefined;
    #unread = false;
    readonly #waiting: (() => void)[] = [];
    #writers: number;

    constructor(writers: number) {
        this.#writers = writers;
    }

    get ended(): boolean {
        return this.#writers === 0;
    }

    // value: the bytes written and not read yet.
    get held(): number {
        return this.#held;
    }

    opened(): void {
        this.#writers += 1;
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
        if (this.#unread || bytes.length === 0) {
            return;
        }
        if (this.#reading === undefined) {
            this.#chunks.push(Uint8Array.from(bytes));
            this.#held += bytes.length;
        } else {
            this.#hand(Uint8Array.from(bytes));
        }
    }

    async write(bytes: Uint8Array, waiter: Waiter): Promise<void> {
        this.#readerThere();
        this.put(bytes);
        while (this.#held > capacity && !this.#unread) {
            await new Promise<void>((resolve) => {
                this.#waiting.push(() => {
                    waiter.woken();
                    resolve();
                });
                waiter.parked();
            });
        }
        this.#readerThere();
    }

    async read(waiter: Waiter): Promise<Uint8Array | undefined> {
        const chunk = this.#chunks.shift();
        if (chunk !== undefined) {
            this.#held -= chunk.length;
            this.#release();
            return chunk;
        }
        if (this.#writers === 0 || this.#unread) {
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

    unread(): void {
        this.#unread = true;
        this.#chunks.length = 0;
        this.#held = 0;
        this.#release();
        this.#hand(undefined);
    }

    #readerThere(): void {
        if (this.#unread) {
            unproven('a write to a stream its reader let go');
        }
    }

    #hand(chunk: Uint8Array | undefined): void {
        const reading = this.#reading;
        this.#reading = undefined;
        reading?.(chunk);
    }

    #release(): void {
        if (this.#held <= capacity || this.#unread) {
            for (const resolve of this.#waiting.splice(0)) {
                resolve();
            }
        }
    }
}
