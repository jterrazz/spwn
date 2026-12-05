import type { Handler } from '../../../../kernel/call/call.ts';
import { withCancel } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { everywhere, machines } from '../../../../kernel/page/navigation.ts';
import { page as pageOf } from '../../../navigation/contract/navigation.ts';
import type { Job } from './life.ts';
import type { Parts } from './parts.ts';

// value: the oracle's cadence (`E/activity/tiers.go:12-13`, `E/engine/jobs/sample.go:52-58`): a machine a window
// watches is beaten every 2 s, any other every minute, in milliseconds.
export const watchedEvery = 2000;
export const idleEvery = 60_000;

// value: the seconds between two runs of a job on one machine when it says none (`design/EXTENSION-ADAPTERS.md` 6).
const jobEvery = 60;

// value: the longest a job may run, in milliseconds, whatever its `every` (`design/EXTENSION-ADAPTERS.md` section 6).
export const boundMost = 30_000;

// value: how long a machine stays watched after a page of it was read: the window reads its page again every 2 s once
// answered, so a page read within this span is a page still open.
const watchedFor = 10_000;

// value: how long the names of the machines are kept before they are read again, and the longest one list of them is
// waited for.
const namesFor = 10_000;

// value: the one lane of a machine that the beat and the long actions share (plan amendment 159): whether a long
// action holds the machine now. The beat asks it and never holds it.
export type Lane = { readonly busy: (machine: string) => boolean };

// value: the lane while no long action registers itself: no machine is ever held.
export const unheld: Lane = { busy: () => false };

// value: what the clock of the engine beats: the jobs of the parts, the lane of each machine, the machines by their
// names, and whether one is stopped.
export type Beaten = {
    readonly jobs: readonly Job[];
    readonly lane: Lane;
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly stopped: (context: Context, machine: string) => Promise<boolean>;
};

// value: the job a machine runs now: until when it may run, and the cut that ends it then.
type Running = { readonly until: number; readonly cut: () => void };

// value: what a beat tells of a job that failed or was cut, one sentence: the job, the machine and why.
export type Tell = (said: string) => void;

const untold: Tell = () => undefined;

// value: the moment of a tick, and what it tells.
type Tick = { readonly at: number; readonly tell: Tell };

// value: the one list of the machines asked now: since when, its answer once it ended, and the cut that ends it.
type Asking = { readonly since: number; readonly answer: Promise<void>; readonly cut: () => void };

function causeOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// value: the machine a page names, by its name and the scope it was read over: a page of one machine, or a page of
// every machine read for one of them; none for a page of every machine read for all, or of no machine.
function watchedBy(page: string, scope: string): string | undefined {
    const [space = '', machine = '', id = '', ...rest] = page.split('/');
    if (space === machines && machine !== '' && id !== '' && rest.length === 0) {
        return machine;
    }
    return scope === '' || scope === everywhere ? undefined : scope;
}

// value: a wait that ends once the signal is aborted, and the letting go of its listener.
function abortion(signal: AbortSignal): readonly [Promise<void>, () => void] {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const ended = (): void => {
        resolve(undefined);
    };
    if (signal.aborted) {
        ended();
    }
    signal.addEventListener('abort', ended, { once: true });
    return [
        promise,
        () => {
            signal.removeEventListener('abort', ended);
        },
    ];
}

export class Beats {
    readonly #given: Beaten;
    readonly #last = new Map<string, number>();
    readonly #ran = new Map<string, number>();
    readonly #running = new Set<string>();
    readonly #jobs = new Map<string, Running>();
    readonly #seen = new Set<string>();
    readonly #until = new Map<string, number>();
    #names: readonly string[] = [];
    #namesAt: number | undefined;
    #asking: Asking | undefined;

    constructor(given: Beaten) {
        this.#given = given;
    }

    // invariant: a page read marks its machine watched from the next tick, for `watchedFor`: what a window reads is
    // what it watches (the oracle held a watch open on the machine instead, `E/engine/process/watching.go:36-51`).
    seen(page: string, scope: string): void {
        const machine = watchedBy(page, scope);
        if (machine !== undefined) {
            this.#seen.add(machine);
        }
    }

    // invariant: one list of the machines is asked at a time, every tick sharing it, and cut once a tick comes
    // `namesFor` after it was asked: the names it had are kept, and asked again `namesFor` later. A tick waits for the
    // list only while no list ever answered; any other beats the names it has.
    async #named(context: Context, at: number, seen: readonly string[]): Promise<readonly string[]> {
        if (this.#asking !== undefined && at - this.#asking.since >= namesFor) {
            this.#asking.cut();
            this.#asking = undefined;
            this.#namesAt = at;
        }
        const unknown = seen.some((one) => !this.#names.includes(one));
        const due = this.#namesAt === undefined || unknown || at - this.#namesAt >= namesFor;
        if (this.#asking === undefined && due) {
            this.#asking = this.#ask(context, at);
        }
        if (this.#asking !== undefined && this.#namesAt === undefined) {
            await this.#asking.answer;
        }
        return this.#names;
    }

    #ask(context: Context, at: number): Asking {
        const [own, cut] = withCancel(context);
        const [aborted, letGo] = abortion(own.signal);
        const listing = async (): Promise<void> => {
            const names = await this.#given.names(own);
            if (!own.signal.aborted) {
                this.#names = names;
            }
        };
        const answer = (async (): Promise<void> => {
            try {
                await Promise.race([listing(), aborted]);
            } catch {
                return;
            } finally {
                letGo();
                if (this.#asking?.since === at) {
                    this.#asking = undefined;
                    this.#namesAt = at;
                }
            }
        })();
        return { answer, cut, since: at };
    }

    // invariant: a tick is told the moment of the clock that holds the engine, and reads no other. It first cuts every
    // job that ran past its bound. A machine is first seen, then beaten once its cadence has passed since: every
    // `watchedEvery` while a page of it was read within `watchedFor`, every `idleEvery` otherwise. Machines are beaten
    // side by side; a machine whose beat still runs is not beaten again (the tick is dropped, never queued), nor one a
    // long action holds, nor a stopped one. The tick ends once every beat it started ended; no call waits for it. The
    // pages read until the tick are taken before it waits for anything, so a read during the wait marks the next one.
    // A job that fails or is cut is told.
    async tick(context: Context, at: number, tell: Tell = untold): Promise<void> {
        for (const running of this.#jobs.values()) {
            if (at >= running.until) {
                running.cut();
            }
        }
        const seen = [...this.#seen];
        this.#seen.clear();
        for (const machine of seen) {
            this.#until.set(machine, at + watchedFor);
        }
        const names = await this.#named(context, at, seen);
        const started: Promise<void>[] = [];
        for (const machine of names) {
            const last = this.#last.get(machine);
            if (last === undefined) {
                this.#last.set(machine, at);
                continue;
            }
            const every = (this.#until.get(machine) ?? at) > at ? watchedEvery : idleEvery;
            if (this.#running.has(machine) || at - last < every) {
                continue;
            }
            this.#last.set(machine, at);
            started.push(this.#beaten(context, machine, { at, tell }));
        }
        await Promise.all(started);
    }

    // invariant: one beat of a machine runs, in the order the parts were listed, each job active there whose `every`
    // passed since it last ran on that machine, one after the other, each told the moment of the tick. A job that
    // fails, or is cut at its bound, stops no other and is tried again when it is next due.
    async #beaten(context: Context, machine: string, when: Tick): Promise<void> {
        this.#running.add(machine);
        try {
            if (this.#given.lane.busy(machine) || (await this.#given.stopped(context, machine))) {
                return;
            }
            for (const job of this.#given.jobs) {
                await this.#due(context, machine, job, when);
            }
        } catch (error) {
            when.tell(`${machine} could not be beaten: ${causeOf(error)}`);
        } finally {
            this.#running.delete(machine);
        }
    }

    async #due(context: Context, machine: string, job: Job, when: Tick): Promise<void> {
        const key = `${machine}\n${job.name}`;
        const every = (job.every ?? jobEvery) * 1000;
        const last = this.#ran.get(key);
        if (last !== undefined && when.at - last < every) {
            return;
        }
        const applies = await (job.applies?.(context, machine) ?? Promise.resolve(true)).catch(
            () => false,
        );
        if (!applies) {
            return;
        }
        this.#ran.set(key, when.at);
        await this.#bounded(context, machine, job, { ...when, bound: Math.min(every, boundMost) });
    }

    // invariant: a job runs in a context of its own, cut once a tick comes at or past its start and its bound: the beat
    // then stops waiting for it, and its signal tells it to stop. A job that fails, or is cut, is told in one sentence.
    async #bounded(
        context: Context,
        machine: string,
        job: Job,
        when: Tick & { readonly bound: number },
    ): Promise<void> {
        const [own, cut] = withCancel(context);
        const [aborted, letGo] = abortion(own.signal);
        let past = false;
        const bounded = (): void => {
            past = true;
            cut();
        };
        this.#jobs.set(machine, { cut: bounded, until: when.at + when.bound });
        const said = `${job.name} on ${machine}`;
        try {
            await Promise.race([job.run(own, machine, new Date(when.at)), aborted]);
            if (past) {
                when.tell(`${said} was cut at its bound of ${String(when.bound / 1000)} s`);
            }
        } catch (error) {
            when.tell(
                past
                    ? `${said} was cut at its bound of ${String(when.bound / 1000)} s`
                    : `${said} failed: ${causeOf(error)}`,
            );
        } finally {
            letGo();
            this.#jobs.delete(machine);
        }
    }
}

// value: the beats of the parts the engine holds: each machine the tree names whatever the others answer, then the
// ones the space gives, each beaten on the jobs of every part, on the lane a long action holds.
export function beatsOf(held: Parts, lane: Lane = unheld): Beats {
    return new Beats({
        jobs: held.jobs,
        lane,
        names: async (context) => [...new Set([...held.here, ...(await held.machines(context))])],
        stopped: held.stopped,
    });
}

function asked(raw: string): { readonly page: string; readonly scope: string } {
    try {
        const said: unknown = JSON.parse(raw);
        if (typeof said !== 'object' || said === null) {
            return { page: '', scope: '' };
        }
        return {
            page: 'page' in said && typeof said.page === 'string' ? said.page : '',
            scope: 'scope' in said && typeof said.scope === 'string' ? said.scope : '',
        };
    } catch {
        return { page: '', scope: '' };
    }
}

// invariant: every read of a page tells the beats which machine a window watches, before it is answered; the read
// itself is answered as it was.
export function watching(program: readonly Handler[], beats: Beats): readonly Handler[] {
    return program.map((handler): Handler => {
        if (handler.meta().name !== pageOf.name) {
            return handler;
        }
        return {
            invoke: async (context, raw, each) => {
                const { page, scope } = asked(raw);
                beats.seen(page, scope);
                return await handler.invoke(context, raw, each);
            },
            meta: () => handler.meta(),
        };
    });
}
