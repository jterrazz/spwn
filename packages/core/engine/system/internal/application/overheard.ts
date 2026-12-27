import type { Hearing } from '../../../../kernel/call/hearing.ts';
import type { KernelClock } from '../../contract/kernel.ts';

// value: a program told as it speaks to one that bounds it, its time counted by the clock of the kernel that runs it.
export class Overheard {
    readonly #clock: KernelClock;
    readonly #hearing: Hearing | undefined;
    readonly #waits: Promise<void>[] = [];
    #waiting = new AbortController();

    constructor(clock: KernelClock, hearing: Hearing | undefined) {
        this.#clock = clock;
        this.#hearing = hearing;
        this.#bounded(hearing?.within);
    }

    readonly hear = (said: string): void => {
        this.#bounded(this.#hearing?.hear(said));
    };

    // value: the program ended: its bound is let go, and never told as passed after.
    async done(): Promise<void> {
        this.#waiting.abort();
        await Promise.all(this.#waits);
    }

    #bounded(within: number | undefined): void {
        if (within !== undefined) {
            this.#waiting.abort();
            this.#waiting = new AbortController();
            this.#waits.push(this.#passed(within, this.#waiting.signal));
        }
    }

    async #passed(within: number, released: AbortSignal): Promise<void> {
        await this.#clock.timer(this.#clock.now() + within, released);
        if (!released.aborted) {
            this.#hearing?.spent();
        }
    }
}
