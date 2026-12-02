import { RefusedError } from '../refused.ts';
import type { Pipe } from './pipe.ts';

// value: how a process ended: its exit code, or the signal that ended it.
export type Exit = { readonly code: number } | { readonly signal: string };

// value: a signal a process is sent that ends it, as every program the machine models takes it.
export type Ending = 'SIGINT' | 'SIGKILL' | 'SIGTERM';

// value: one process of the machine: its number, its group and session, its user, the pipes it may write, whether
// it is alive, and its end once it came.
export interface Proc {
    readonly exited: Promise<Exit>;
    readonly gid: number;
    readonly pgid: number;
    readonly pid: number;
    readonly sid: number;
    readonly uid: number;
    readonly writes: readonly Pipe[];
    alive: boolean;
    readonly end: (exit: Exit) => void;
}

// value: a sleeper of the machine: the time of the clock it wakes at, and its waking.
interface Sleeper {
    readonly at: number;
    readonly wake: () => void;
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

// value: the processes of one machine, its sleepers on its clock, and the branches its process verbs answered by.
export class Processes {
    readonly branches = new Set<ProcessBranch>();
    readonly #draw: () => number;
    readonly #given = new Set<number>([1]);
    readonly #table = new Map<number, Proc>();
    readonly #sleepers: Sleeper[] = [];

    constructor(seed: number) {
        this.#draw = drawer(seed);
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

    // value: a process made alive: its end lets go of every pipe it may write and takes it from the table, as the
    // runtime that waits for it does, so its number names nothing after.
    born(given: Omit<Proc, 'alive' | 'end' | 'exited'>): Proc {
        const { promise, resolve } = Promise.withResolvers<Exit>();
        const proc: Proc = {
            ...given,
            alive: true,
            end: (exit) => {
                if (!proc.alive) {
                    return;
                }
                proc.alive = false;
                this.#table.delete(proc.pid);
                for (const pipe of proc.writes) {
                    pipe.closed();
                }
                resolve(exit);
            },
            exited: promise,
        };
        this.#table.set(proc.pid, proc);
        return proc;
    }

    alive(pid: number): Proc | undefined {
        return this.#table.get(pid);
    }

    group(pgid: number): readonly Proc[] {
        return [...this.#table.values()].filter((each) => each.pgid === pgid);
    }

    // value: a sleep on the machine's clock: it ends once the clock reaches its time, which a timer moves.
    async sleep(at: number): Promise<void> {
        const { promise, resolve } = Promise.withResolvers<number>();
        this.#sleepers.push({
            at,
            wake: () => {
                resolve(at);
            },
        });
        await promise;
    }

    // invariant: the clock moved to a time wakes every sleeper whose time it reached, the earliest first.
    reached(now: number): void {
        const woken = this.#sleepers
            .filter((each) => each.at <= now)
            .toSorted((one, other) => one.at - other.at);
        for (const each of woken) {
            this.#sleepers.splice(this.#sleepers.indexOf(each), 1);
            each.wake();
        }
    }
}

// invariant: what no case has proven a process verb answers is refused with a sentence, never answered by guess.
export function unproven(what: string): never {
    throw new RefusedError(
        `nobody has proven what ${what} answers on the emulated kernel: add a case`,
    );
}
