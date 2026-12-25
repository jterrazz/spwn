import { background } from '../../../../../../kernel/confirmation/context.ts';
import type { After } from '../../../../internal/application/after.ts';
import { Beats } from '../../../../internal/application/beats.ts';
import type { Job } from '../../../../internal/application/life.ts';

export const minute = 60_000;

export async function settledTurns(): Promise<void> {
    for (let turn = 0; turn < 40; turn += 1) {
        await Promise.resolve();
    }
}

// value: timers the proof moves by hand: what each was set for is done as `pass` reaches its moment, and `waiting` is
// how many stand.
export function timers(): {
    readonly after: After;
    readonly pass: (ms: number) => Promise<void>;
    readonly waiting: () => number;
} {
    const set = new Map<number, { readonly at: number; readonly done: () => void }>();
    let [now, last] = [0, 0];
    return {
        after: (ms, done) => {
            last += 1;
            const id = last;
            set.set(id, { at: now + ms, done });
            return () => {
                set.delete(id);
            };
        },
        pass: async (ms) => {
            now += ms;
            for (const [id, { at, done }] of set) {
                if (at <= now) {
                    set.delete(id);
                    done();
                }
            }
            await settledTurns();
        },
        waiting: () => set.size,
    };
}

// value: what a fleet of three machines is handed: `dev` and `ops` running, `lab` stopped; a machine named in `failing`
// fails its jobs, one in `hanging` never ends them until it is let go, and one in `held` has its lane held by a long
// action; each job run is written down by the minute of the tick that started it.
export type Fleet = {
    readonly beats: Beats;
    readonly beaten: string[];
    readonly failing: Set<string>;
    readonly hanging: Set<string>;
    readonly held: Set<string>;
    readonly hung: Map<string, () => void>;
    readonly pass: (ms: number) => Promise<void>;
    readonly told: string[];
};

type Given = Omit<Fleet, 'beats' | 'pass'>;

// value: a job of that name, run every `every` seconds, that writes down each run and fails or hangs as its machine is
// told to.
export function ran(given: Given, name: string, every = 60): Job {
    return {
        every,
        name,
        run: async (context, machine, at) => {
            given.beaten.push(`${String(at.getTime() / minute)} ${machine} ${name}`);
            if (given.hanging.has(machine)) {
                await new Promise<void>((resolve) => {
                    given.hung.set(machine, resolve);
                    context.signal.addEventListener('abort', () => {
                        given.beaten.push(`${machine} ${name} cut`);
                    });
                });
            }
            if (given.failing.has(machine)) {
                throw new Error(`${machine} could not be beaten`);
            }
        },
    };
}

export function fleet(jobs: (given: Given) => readonly Job[]): Fleet {
    const given: Given = {
        beaten: [],
        failing: new Set(),
        hanging: new Set(),
        held: new Set(),
        hung: new Map(),
        told: [],
    };
    const { after, pass } = timers();
    const beats = new Beats({
        after,
        jobs: jobs(given),
        lane: { busy: (machine) => given.held.has(machine) },
        names: async () => await Promise.resolve(['dev', 'lab', 'ops']),
        stopped: async (_context, machine) => await Promise.resolve(machine === 'lab'),
    });
    return { ...given, beats, pass };
}

// value: one tick at that minute of the clock.
export async function tick(given: Fleet, at: number): Promise<void> {
    await given.beats.tick(background(), at * minute, (said) => {
        given.told.push(said);
    });
}
