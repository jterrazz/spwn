import { RefusedError } from '../refused.ts';
import { Scheduler } from './clock.ts';
import type { Time, Waiter } from './clock.ts';
import type { Pipe } from './pipe.ts';

// value: how a process ended: its exit code, or the signal that ended it.
export type Exit = { readonly code: number } | { readonly signal: string };

// value: a signal a process is sent that ends it, as every program the machine models takes it.
export type Ending = 'SIGINT' | 'SIGKILL' | 'SIGTERM';

// value: whether the program that drives the machine wrote to a process's input since it last read what the process
// said: bytes the process may or may not have answered yet.
export interface Feed {
    unread: boolean;
}

// value: one process of the machine: its number, its group and session, its user, what it runs, the kernel process
// that started it (none when a program started it), the pipes it may write and its feed; whether it is alive, whether
// it waits, and whether its end was read by its starter; its end once it came, or the refusal that ended it, waited
// for by someone who parks meanwhile.
export interface Proc {
    readonly feed: Feed;
    readonly gid: number;
    readonly label: string;
    readonly pgid: number;
    readonly pid: number;
    readonly sid: number;
    readonly starter: number | undefined;
    readonly uid: number;
    readonly writes: readonly Pipe[];
    alive: boolean;
    reaped: boolean;
    waiting: boolean;
    readonly end: (exit: Exit) => void;
    readonly fail: (error: unknown) => void;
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
    'spawn/EACCES',
    'spawn/EINVAL',
    'spawn/ENOENT',
    'spawn/ENOTDIR',
    'spawn/laid',
    'spawn/started',
] as const;

export type ProcessBranch = (typeof processBranches)[number];

// value: the highest number a process holds on any system the machine stands for (Linux's `pid_max` at most); a
// number past it names nothing on either.
export const highestPid = 4_194_304;

// invariant: a number is drawn for each process from the machine's seed, never 1, which the first process of the
// system holds, and never one a process of the machine holds, alive or not: a number is given once.
function drawer(seed: number): () => number {
    let state = seed % 2_147_483_647 || 1;
    return () => {
        state = (state * 48_271) % 2_147_483_647;
        return 300 + (state % 99_000);
    };
}

type Ended = { readonly exit: Exit } | { readonly failed: unknown };

// value: the processes of one machine, the kernel processes it runs as, the scheduler of its time, and the branches
// its process verbs answered by.
export class Processes {
    readonly branches = new Set<ProcessBranch>();
    readonly scheduler: Scheduler;
    readonly #draw: () => number;
    readonly #given = new Set<number>([1]);
    readonly #kernels = new Set<number>();
    readonly #known = new Map<number, Proc>();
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

    // invariant: a number asked is given once: a second process asking a number already given, the default one
    // included, is refused, as no case proves what two processes of one number answer.
    number(wanted?: number): number {
        if (wanted !== undefined) {
            if (this.#given.has(wanted)) {
                unproven(`a second process numbered ${String(wanted)}`);
            }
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

    // value: a number taken by a process the kernel runs as, which no other process of the machine signals or asks.
    kernel(pid: number): void {
        this.#kernels.add(this.number(pid));
    }

    isKernel(pid: number): boolean {
        return this.#kernels.has(pid);
    }

    // value: a process made alive: its end lets go of every pipe it may write, of its timers, and takes it from the
    // table, so its number names nothing alive after; who waited for it is woken. A failure ends it the same way and is
    // thrown to whoever waits for its end.
    born(given: Omit<Proc, 'alive' | 'end' | 'fail' | 'reaped' | 'waited' | 'waiting'>): Proc {
        const { promise, resolve } = Promise.withResolvers<Ended>();
        const waiters: Waiter[] = [];
        const ended = (told: Ended): void => {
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
            resolve(told);
            this.scheduler.settle();
        };
        const proc: Proc = {
            ...given,
            alive: true,
            end: (exit) => {
                ended({ exit });
            },
            fail: (error) => {
                ended({ failed: error });
            },
            reaped: false,
            waited: async (waiter) => {
                if (proc.alive) {
                    waiters.push(waiter);
                    waiter.parked();
                }
                const told = await promise;
                if ('failed' in told) {
                    throw told.failed;
                }
                return told.exit;
            },
            waiting: false,
        };
        this.#table.set(proc.pid, proc);
        this.#known.set(proc.pid, proc);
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

    // value: a process the machine ever ran by its number, alive or ended.
    known(pid: number): Proc | undefined {
        return this.#known.get(pid);
    }

    group(pgid: number): readonly Proc[] {
        return [...this.#table.values()].filter((each) => each.pgid === pgid);
    }

    // value: the processes of a group that ended and whose end nobody read: the real runtime, or the first process of
    // the system for an orphan, reaps each when it gets to it.
    unreaped(pgid: number): readonly Proc[] {
        return [...this.#known.values()].filter(
            (each) => each.pgid === pgid && !each.alive && !each.reaped,
        );
    }

    // value: a sleep of a process on the machine's time: it ends once the time jumps to it.
    async sleep(proc: Proc, at: number): Promise<void> {
        await this.scheduler.timer(at, this.waiterOf(proc), proc.pid);
    }
}

// value: a wait that counts for nothing: a promise of an end the machine's time does not wait for.
export const unwaited: Waiter = {
    parked: () => undefined,
    woken: () => undefined,
};

// invariant: what no case has proven a process verb answers is refused with a sentence, never answered by guess.
export function unproven(what: string): never {
    throw new RefusedError(
        `nobody has proven what ${what} answers on the emulated kernel: add a case`,
    );
}
