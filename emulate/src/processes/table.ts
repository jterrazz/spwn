import { RefusedError } from '../refused.ts';
import { Scheduler } from './clock.ts';
import type { Time, Waiter } from './clock.ts';
import type { Pipe } from './pipe.ts';

// value: how a process ended: its exit code, or the signal that ended it.
export type Exit = { readonly code: number } | { readonly signal: string };

// value: a signal a process is sent that ends it, as every program the machine models takes it.
export type Ending = 'SIGINT' | 'SIGKILL' | 'SIGTERM';

// value: one process of the machine: its number, its group and session, its user, the pipes it may write, whether
// it is alive and whether it waits, its end once it came, and that end waited for by someone who parks meanwhile.
export interface Proc {
    readonly gid: number;
    readonly pgid: number;
    readonly pid: number;
    readonly sid: number;
    readonly uid: number;
    readonly writes: readonly Pipe[];
    alive: boolean;
    waiting: boolean;
    readonly end: (exit: Exit) => void;
    readonly waited: (waiter: Waiter) => Promise<Exit>;
}

// value: the branches a process verb answers by, each the name of the kernel case that proves it.
export const processBranches = [
    'child/closed',
    'dial/accepted',
    'dial/ENOENT',
    'getpgid/ESRCH',
    'getpgid/group',
    'getsid/session',
    'kill/EINVAL',
    'kill/EPERM-first',
    'kill/ESRCH',
    'kill/ESRCH-group',
    'kill/asked',
    'kill/group',
    'kill/signalled',
    'listen/EADDRINUSE',
    'listen/bound',
    'spawn/EINVAL',
    'spawn/ENOENT',
    'spawn/laid',
    'spawn/started',
] as const;

export type ProcessBranch = (typeof processBranches)[number];

// invariant: a number is drawn for each process from the machine's seed, never 1, which the first process of the
// system holds, and never one a process of the machine holds, alive or not: a number is given once.
function drawer(seed: number): () => number {
    let state = seed % 2_147_483_647 || 1;
    return () => {
        state = (state * 48_271) % 2_147_483_647;
        return 300 + (state % 99_000);
    };
}

// value: the processes of one machine, the scheduler of its time, and the branches its process verbs answered by.
export class Processes {
    readonly branches = new Set<ProcessBranch>();
    readonly scheduler: Scheduler;
    readonly #draw: () => number;
    readonly #given = new Set<number>([1]);
    readonly #table = new Map<number, Proc>();

    constructor(seed: number, time: Time) {
        this.#draw = drawer(seed);
        this.scheduler = new Scheduler(time, () =>
            [...this.#table.values()].some((each) => !each.waiting),
        );
    }

    took(branch: ProcessBranch): void {
        this.branches.add(branch);
    }

    number(wanted?: number): number {
        if (wanted !== undefined) {
            this.#given.add(wanted);
            return wanted;
        }
        for (;;) {
            const drawn = this.#draw();
            if (!this.#given.has(drawn)) {
                this.#given.add(drawn);
                return drawn;
            }
        }
    }

    // value: a process made alive: its end lets go of every pipe it may write, of its timers, and takes it from the
    // table, as the runtime that waits for it does, so its number names nothing after; who waited for it is woken.
    born(given: Omit<Proc, 'alive' | 'end' | 'waited' | 'waiting'>): Proc {
        const { promise, resolve } = Promise.withResolvers<Exit>();
        const waiters: Waiter[] = [];
        const proc: Proc = {
            ...given,
            alive: true,
            end: (exit) => {
                if (!proc.alive) {
                    return;
                }
                proc.alive = false;
                this.#table.delete(proc.pid);
                this.scheduler.forget(proc.pid);
                for (const pipe of proc.writes) {
                    pipe.closed();
                }
                for (const waiter of waiters.splice(0)) {
                    waiter.woken();
                }
                resolve(exit);
                this.scheduler.settle();
            },
            waited: async (waiter) => {
                if (proc.alive) {
                    waiters.push(waiter);
                    waiter.parked();
                }
                return await promise;
            },
            waiting: false,
        };
        this.#table.set(proc.pid, proc);
        return proc;
    }

    // value: the waits of a process: it parks, and the machine is read for quiescence, until it is woken.
    waiterOf(proc: Proc): Waiter {
        return {
            parked: () => {
                proc.waiting = true;
                this.scheduler.settle();
            },
            woken: () => {
                proc.waiting = false;
            },
        };
    }

    alive(pid: number): Proc | undefined {
        return this.#table.get(pid);
    }

    group(pgid: number): readonly Proc[] {
        return [...this.#table.values()].filter((each) => each.pgid === pgid);
    }

    // value: a sleep of a process on the machine's time: it ends once the time jumps to it.
    async sleep(proc: Proc, at: number): Promise<void> {
        await this.scheduler.timer(at, this.waiterOf(proc), proc.pid);
    }
}

// invariant: what no case has proven a process verb answers is refused with a sentence, never answered by guess.
export function unproven(what: string): never {
    throw new RefusedError(
        `nobody has proven what ${what} answers on the emulated kernel: add a case`,
    );
}
