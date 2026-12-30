import { asReading, readingTime, withCancel } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { withBegins } from '../../../../kernel/confirmation/doing.ts';
import type { Begins } from '../../../../kernel/confirmation/doing.ts';
import { because } from '../../../../kernel/confirmation/reason.ts';
import { abortion } from './abortion.ts';
import { after } from './after.ts';
import type { After } from './after.ts';
import { firstOf } from './keeping.ts';
import type { Job } from './life.ts';
import type { Looking } from './looked.ts';
import type { Parts } from './parts.ts';
import { settling } from './settling.ts';

// value: the milliseconds between two beats, the only thing the engine wakes for by itself: no job may ask for less.
export const beatEvery = 60_000;

// value: how much sooner than its `every` a job may run, in milliseconds: a timer that fires a hair early skips no beat.
const early = 1000;

// value: the longest a job may run, in milliseconds, whatever its `every`.
export const boundMost = 30_000;

// value: the longest the list of the machines may take, in milliseconds.
export const listBound = 10_000;

// value: the one lane of a machine that the beat and the long actions share: whether a long action holds the machine
// now. The beat asks it and never holds it.
export type Lane = { readonly busy: (machine: string) => boolean };

// value: the lane while no long action registers itself: no machine is ever held.
export const unheld: Lane = { busy: () => false };

// value: what the clock of the engine beats: the jobs of the parts, the lane of each machine, the machines by their
// names, and whether one is stopped.
export type Beaten = {
    // value: what cuts a job at its bound, the timers of the process when none is handed.
    readonly after?: After;
    // value: what is told of the acts a beat does by itself; none tells nobody.
    readonly begins?: Begins | undefined;
    readonly jobs: readonly Job[];
    // value: what a beat asks before any machine, beside the beats of them all (`settling`).
    readonly first?: ReturnType<typeof settling>;
    readonly lane: Lane;
    // value: one look at the machines shared by a beat, the context as it is where the machinery shares none.
    readonly looking?: Looking | undefined;
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly stopped: (context: Context, machine: string) => Promise<boolean>;
};

// value: what a beat tells of a job that failed or was cut, one sentence: the job, the machine and why.
export type Tell = (said: string) => void;

const untold: Tell = () => undefined;

// value: the moment of a beat, and what it tells.
type Tick = { readonly at: number; readonly tell: Tell };

function causeOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

export class Beats {
    readonly every = beatEvery;
    readonly #given: Beaten & { readonly after: After; readonly looking: Looking };
    readonly #first: ReturnType<typeof settling>;
    readonly #ran = new Map<string, number>();
    readonly #running = new Set<string>();
    #names: readonly string[] = [];

    constructor(given: Beaten) {
        this.#given = {
            ...given,
            after: given.after ?? after,
            looking: given.looking ?? ((context) => context),
        };
        this.#first = given.first ?? settling(undefined);
    }

    // invariant: a tick is one beat, told the moment of the clock that holds the engine, and reads no other. A machine
    // is first seen, then beaten from the next beat on. Machines are beaten side by side; one whose beat still runs is
    // not beaten again (the beat is dropped, never queued), nor one a long action holds, nor a stopped one. The tick
    // ends once every beat it started ended; no call waits for it. The names, whether each machine is stopped, the
    // gates, the readings and the handle of a job that acts share one look at the machines; what is done first, and
    // what a job that acts does, look for themselves.
    async tick(parent: Context, at: number, tell: Tell = untold): Promise<void> {
        const { begins } = this.#given;
        const asked = begins === undefined ? parent : withBegins(parent, begins);
        const context = this.#given.looking(asked);
        const started = [this.#first(asked, at, tell)];
        const known = this.#names;
        for (const machine of await this.#named(because(context, 'machines.list'))) {
            if (known.includes(machine) && !this.#running.has(machine)) {
                started.push(this.#beaten(because(context, 'beat'), machine, { at, tell }));
            }
        }
        await Promise.all(started);
    }

    // invariant: a list that fails, or is cut at its bound, keeps the last names, and one that answers late says none.
    async #named(context: Context): Promise<readonly string[]> {
        try {
            const names = await this.#within(context, listBound, this.#given.names);
            this.#names = names ?? this.#names;
        } catch {
            return this.#names;
        }
        return this.#names;
    }

    // value: what is asked in a context of its own, cut at its bound: the answer, or none once it was cut.
    async #within<T>(
        context: Context,
        bound: number,
        ask: (own: Context) => Promise<T>,
    ): Promise<T | undefined> {
        const [own, cut] = withCancel(context);
        const [aborted, letGo] = abortion(own.signal);
        const called = this.#given.after(bound, cut);
        try {
            const answer = await Promise.race([ask(own), aborted]);
            return answer ?? undefined;
        } finally {
            called();
            letGo();
        }
    }

    // invariant: one beat of a machine runs, in the order the parts were listed, each job active there whose `every`
    // passed since it last ran on that machine, one after the other, each told the moment of the beat: the jobs that
    // read first, then those that act, so a long act leaves no reading of the beat past its bound. A job that fails, or
    // is cut at its bound, stops no other and is tried again when it is next due. Once the engine ends, none begins.
    async #beaten(context: Context, machine: string, when: Tick): Promise<void> {
        this.#running.add(machine);
        try {
            if (this.#given.lane.busy(machine) || (await this.#given.stopped(context, machine))) {
                return;
            }
            const { jobs } = this.#given;
            for (const job of [
                ...jobs.filter((one) => one.acts === undefined),
                ...jobs.filter((one) => one.acts !== undefined),
            ]) {
                if (context.signal.aborted) {
                    return;
                }
                await this.#due(because(context, job.name), machine, job, when);
            }
        } catch (error) {
            when.tell(`${machine} could not be beaten: ${causeOf(error)}`);
        } finally {
            this.#running.delete(machine);
        }
    }

    // invariant: a last run later than this beat is a clock set back since: the job is due, never held until the clock
    // comes back to it.
    async #due(context: Context, machine: string, job: Job, when: Tick): Promise<void> {
        const key = `${machine}\n${job.name}`;
        const since = when.at - (this.#ran.get(key) ?? Number.NEGATIVE_INFINITY);
        if (since >= 0 && since < job.every * 1000 - early) {
            return;
        }
        let applies = true;
        try {
            applies = (await job.applies?.(context, machine)) ?? true;
        } catch (error) {
            this.#ran.set(key, when.at);
            when.tell(`${job.name} on ${machine} was not run: ${causeOf(error)}`);
            return;
        }
        if (!applies || context.signal.aborted) {
            return;
        }
        this.#ran.set(key, when.at);
        await this.#bounded(context, machine, job, when);
    }

    // invariant: a job runs in a context of its own, cut by its own timer at its bound: the beat then stops waiting for
    // it, and its signal tells it to stop. A job that fails, or is cut, is told in one sentence. A job that reads is a
    // reading: what it runs on a guest is given `readingTime`. A job that acts is an act under its own bound: what it
    // runs on a guest is given no reading's time, so a step of it that takes longer than a reading ends.
    async #bounded(context: Context, machine: string, job: Job, when: Tick): Promise<void> {
        const { acts } = job;
        const bound = acts === undefined ? boundMost : acts.bound * 1000;
        const said = `${job.name} on ${machine}`;
        let given = context;
        let failed: string | undefined;
        try {
            await this.#within(context, bound, async (own) => {
                given = own;
                await job.run(
                    acts === undefined ? asReading(own, readingTime) : own,
                    machine,
                    new Date(when.at),
                );
            });
        } catch (error) {
            failed = `${said} failed: ${causeOf(error)}`;
        }
        if (context.signal.aborted) {
            return;
        }
        if (given.signal.aborted) {
            when.tell(`${said} was cut at its bound of ${String(bound / 1000)} s`);
        } else if (failed !== undefined) {
            when.tell(failed);
        }
    }
}

// value: the beats of the parts the engine holds: each machine the tree names whatever the others answer, then the
// ones the machinery gives, each beaten on the jobs of every part, on the lane a long action holds. `again`
// asks once more what a slow guest cut.
export function beatsOf(
    held: Parts,
    again: () => Promise<void>,
    begins?: Begins,
    lane: Lane = unheld,
): Beats {
    const first = firstOf(settling(held.settle), held.keeping);
    return new Beats({
        begins,
        first: async (...given) => {
            await Promise.all([first(...given), again()]);
        },
        jobs: held.jobs,
        lane,
        looking: held.looking,
        names: async (context) => [...new Set([...held.here, ...(await held.machines(context))])],
        stopped: held.stopped,
    });
}
