import { Pace } from './pace.ts';

// value: the share of the time one far end may take without a wait for what the others spent.
const light = 1 / 100;

// invariant: what all far ends of a kind take together is a share of the time, and one that takes under a hundredth of it
// does not wait for what the others spent. That hundredth belongs to who is dialed, not to a connection: one that hangs
// up and is dialed again finds what it owed, and one whose name is not known yet waits as the others do.
export class Budget {
    readonly #all: Pace;
    readonly #burst: number;
    readonly #each = new Map<string, Pace>();

    constructor(share: number, burst: number) {
        this.#all = new Pace(share, burst);
        this.#burst = burst;
    }

    // value: how long nothing more is to be read from `who`, once `ms` of reading it ended at `at`.
    spent(at: number, ms: number, who: string | undefined): number {
        const wait = this.#all.spent(at, ms);
        if (who === undefined) {
            return wait;
        }
        const own = this.#each.get(who) ?? new Pace(light, this.#burst);
        this.#each.set(who, own);
        return own.spent(at, ms) === 0 ? 0 : wait;
    }
}
