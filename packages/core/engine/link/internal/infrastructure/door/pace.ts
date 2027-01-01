// value: the longest a far end is left unread at once, far under the time that holds it as gone.
const longest = 1000;

// invariant: what reading costs is a share of the time that passes: past a burst, each millisecond spent is owed back as
// the time that buys it, so a flood, whatever its messages are, leaves the rest to everybody else. No more is owed than
// the longest wait buys, so what comes after a flood does not pay for it once it is over.
export class Pace {
    readonly #burst: number;
    readonly #share: number;
    #at = 0;
    #owed = 0;

    constructor(share: number, burst: number) {
        this.#share = share;
        this.#burst = burst;
    }

    // value: how long nothing more is to be read, once `ms` of reading ended at `at`.
    spent(at: number, ms: number): number {
        const left = Math.max(0, this.#owed - (at - this.#at) * this.#share);
        this.#owed = Math.min(this.#burst + longest * this.#share, left + ms);
        this.#at = at;
        return Math.min(longest, Math.max(0, this.#owed - this.#burst) / this.#share);
    }
}
