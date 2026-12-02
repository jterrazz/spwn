// value: one who may wait on the machine: parked the moment it truly waits, woken the moment what it waits for comes.
export interface Waiter {
    readonly parked: () => void;
    readonly woken: () => void;
}

// value: the time of the machine, read and moved forward.
export interface Time {
    readonly move: (at: number) => void;
    readonly now: () => number;
}

// value: a time the machine waits for: when it comes, whose sleep it is when a process sleeps, and what it wakes.
interface Timer {
    readonly at: number;
    readonly fire: () => void;
    readonly owner: number | undefined;
}

// invariant: amendment 50: the machine's time moves only when the machine is quiescent: no emulated process runnable,
// and the program that drives the machine waiting on it with no answer of the machine left for it to take. Then the
// time jumps to the earliest timer, the first set of those at one time, and fires it, and the machine is read again.
// Quiescence is read from the machine's own state at each wait that begins and each process that ends, never from the
// host's loop, so a run answers the same on every host.
export class Scheduler {
    readonly #runnable: () => boolean;
    readonly #time: Time;
    readonly #timers: Timer[] = [];
    #answered = false;
    #settling = false;
    #waits = 0;

    constructor(time: Time, runnable: () => boolean) {
        this.#time = time;
        this.#runnable = runnable;
    }

    // value: a wait of the program that drives the machine: while it waits and took every answer it was handed, the
    // machine may be quiescent; an answer handed makes it runnable until it waits again.
    driver(): Waiter {
        let waiting = false;
        return {
            parked: () => {
                waiting = true;
                this.#waits += 1;
                this.#answered = false;
                this.settle();
            },
            woken: () => {
                if (waiting) {
                    waiting = false;
                    this.#waits -= 1;
                    this.#answered = true;
                }
            },
        };
    }

    // invariant: a timer whose time came, or whose signal is aborted, resolves at once; any other waits for the time
    // to jump to it, or for its signal.
    async timer(
        at: number,
        waiter: Waiter,
        owner?: number,
        cancelled?: AbortSignal,
    ): Promise<void> {
        if (at <= this.#time.now() || cancelled?.aborted === true) {
            return;
        }
        const { promise, resolve } = Promise.withResolvers<undefined>();
        let fired = false;
        const timer: Timer = {
            at,
            fire: () => {
                if (!fired) {
                    fired = true;
                    waiter.woken();
                    resolve(undefined);
                }
            },
            owner,
        };
        const aborted = (): void => {
            this.#drop(timer);
            timer.fire();
        };
        this.#timers.push(timer);
        cancelled?.addEventListener('abort', aborted, { once: true });
        waiter.parked();
        await promise;
        cancelled?.removeEventListener('abort', aborted);
    }

    // value: the timers of a process that ended, taken away: nothing of it is waited for.
    forget(owner: number): void {
        for (const timer of this.#timers.filter((each) => each.owner === owner)) {
            this.#drop(timer);
        }
    }

    settle(): void {
        if (this.#settling) {
            return;
        }
        this.#settling = true;
        try {
            for (let next = this.#due(); next !== undefined; next = this.#due()) {
                this.#drop(next);
                this.#time.move(next.at);
                next.fire();
            }
        } finally {
            this.#settling = false;
        }
    }

    #due(): Timer | undefined {
        if (this.#waits === 0 || this.#answered || this.#runnable()) {
            return undefined;
        }
        let earliest: Timer | undefined;
        for (const timer of this.#timers) {
            if (earliest === undefined || timer.at < earliest.at) {
                earliest = timer;
            }
        }
        return earliest;
    }

    #drop(timer: Timer): void {
        const at = this.#timers.indexOf(timer);
        if (at !== -1) {
            this.#timers.splice(at, 1);
        }
    }
}
