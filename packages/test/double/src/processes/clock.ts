import { RefusedError } from '../refused.ts';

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

// invariant: amendments 50 and 53: the machine's time moves only when the machine is quiescent: no emulated process
// runnable, and the program that drives the machine waiting on it with nothing left to do, which the end of the job
// queue tells (`setImmediate` runs once every job before it ran). Then the time jumps to the earliest timer, the first
// set of those at one time, fires it, and the machine is read again at the next end of the queue. The end of the job
// queue is the one host signal read: no host timer, no host I/O; host I/O the machine was handed and still in flight
// then refuses the jump with a sentence the proof must read, and the time never moves again for that machine.
export class Scheduler {
    readonly #ends = new Set<number>();
    readonly #runnable: () => boolean;
    readonly #time: Time;
    readonly #timers: Timer[] = [];
    #checking = false;
    #hosted = 0;
    #refused: RefusedError | undefined;
    #waits = 0;

    constructor(time: Time, runnable: () => boolean) {
        this.#time = time;
        this.#runnable = runnable;
    }

    // invariant: a read of a program's end is a wait of the driver only until the driver next calls the machine: a
    // driver that awaits the end calls nothing meanwhile, and one that goes on from a mere read is not waiting on it.
    // Reading two ends at once keeps both: a read is no call.

    endRead(pid: number): void {
        this.#ends.add(pid);
        this.settle();
    }

    called(): void {
        this.#ends.clear();
    }

    // value: a wait of the program that drives the machine, counted while it lasts.
    driver(): Waiter {
        let waiting = false;
        return {
            parked: () => {
                waiting = true;
                this.#waits += 1;
                this.settle();
            },
            woken: () => {
                if (waiting) {
                    waiting = false;
                    this.#waits -= 1;
                }
            },
        };
    }

    // invariant: the refusal is opt-in: only host I/O a run hands the machine through `hosted` is counted while it is
    // in flight, so the time refuses to jump meanwhile; host I/O or a host timer a proof awaits bare is not seen here,
    // and rule I-31 refuses it in every proof that composes an emulated machine.
    async hosted<Value>(work: Promise<Value>): Promise<Value> {
        this.#hosted += 1;
        try {
            return await work;
        } finally {
            this.#hosted -= 1;
        }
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
        this.#ends.delete(owner);
        for (const timer of this.#timers.filter((each) => each.owner === owner)) {
            this.#drop(timer);
        }
    }

    // value: the machine read for quiescence at the next end of the job queue, once however often it is asked.
    settle(): void {
        if (this.#checking || this.#refused !== undefined) {
            return;
        }
        this.#checking = true;
        setImmediate(() => {
            this.#checking = false;
            this.#check();
        });
    }

    #check(): void {
        const next = this.#due();
        if (next === undefined) {
            return;
        }
        if (this.#hosted > 0) {
            this.#refused = new RefusedError(
                `the machine's time may not jump while host I/O it was handed is in flight (${String(this.#hosted)}): a run mixes real I/O with virtual time`,
            );
            return;
        }
        this.#drop(next);
        this.#time.move(next.at);
        next.fire();
        this.settle();
    }

    #due(): Timer | undefined {
        if ((this.#waits === 0 && this.#ends.size === 0) || this.#runnable()) {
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
