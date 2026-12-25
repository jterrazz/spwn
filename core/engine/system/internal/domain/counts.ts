// value: what is counted of a process at rest: the programs it started, the times a timer woke it, and the bytes it
// wrote to a file.
export type Counted = 'bytes' | 'programs' | 'wakeups';

export type Tally = Readonly<Record<Counted, Readonly<Record<string, number>>>>;

// invariant: a count is a number under a reason, and a reason is a word of this program or the last name of the program
// it started: never an argument, an environment, a path or a byte of what was written, so a count can be shown.
export class Counts {
    readonly #held: Readonly<Record<Counted, Map<string, number>>> = {
        bytes: new Map(),
        programs: new Map(),
        wakeups: new Map(),
    };

    add(what: Counted, reason: string, many = 1): void {
        const held = this.#held[what];
        held.set(reason, (held.get(reason) ?? 0) + many);
    }

    read(): Tally {
        return {
            bytes: Object.fromEntries(this.#held.bytes),
            programs: Object.fromEntries(this.#held.programs),
            wakeups: Object.fromEntries(this.#held.wakeups),
        };
    }
}
