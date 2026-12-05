import type { Handler } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { everywhere, machines } from '../../../../kernel/page/navigation.ts';
import { page as pageOf } from '../../../navigation/contract/navigation.ts';
import { beating } from './life.ts';
import type { Parts } from './parts.ts';

// value: the oracle's cadence (`E/activity/tiers.go:12-13`, `E/engine/jobs/sample.go:52-58`): a machine a window
// watches is beaten every 2 s, any other every minute, in milliseconds.
export const watchedEvery = 2000;
export const idleEvery = 60_000;

// value: how long a machine stays watched after a page of it was read: the window reads its page again every 2 s once
// answered, so a page read within this span is a page still open.
const watchedFor = 10_000;

// value: how long the names of the machines are kept before they are read again.
const namesFor = 10_000;

// value: what the clock of the engine beats: one machine's beat, the machines by their names, and whether one is
// stopped.
export type Beaten = {
    readonly beat: (context: Context, machine: string) => Promise<unknown>;
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly stopped: (context: Context, machine: string) => Promise<boolean>;
};

// value: the machine a page names, by its name and the scope it was read over: a page of one machine, or a page of
// every machine read for one of them; none for a page of every machine read for all, or of no machine.
function watchedBy(page: string, scope: string): string | undefined {
    const [space = '', machine = '', id = '', ...rest] = page.split('/');
    if (space === machines && machine !== '' && id !== '' && rest.length === 0) {
        return machine;
    }
    return scope === '' || scope === everywhere ? undefined : scope;
}

export class Beats {
    readonly #given: Beaten;
    readonly #last = new Map<string, number>();
    readonly #running = new Set<string>();
    readonly #seen = new Set<string>();
    readonly #until = new Map<string, number>();
    #names: readonly string[] = [];
    #namesAt: number | undefined;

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

    async #named(context: Context, at: number): Promise<readonly string[]> {
        const unknown = [...this.#seen].some((one) => !this.#names.includes(one));
        if (this.#namesAt === undefined || unknown || at - this.#namesAt >= namesFor) {
            this.#names = await this.#given.names(context).catch(() => this.#names);
            this.#namesAt = at;
        }
        return this.#names;
    }

    // invariant: a tick is told the moment of the clock that holds the engine, and reads no other. A machine is first
    // seen, then beaten once its cadence has passed since: every `watchedEvery` while a page of it was read within
    // `watchedFor`, every `idleEvery` otherwise. A stopped machine is not beaten; one whose beat still runs is not
    // beaten again; a beat that fails stops no other, and is tried again at its next turn. The tick ends once every beat
    // it started ended.
    async tick(context: Context, at: number): Promise<void> {
        for (const machine of this.#seen) {
            this.#until.set(machine, at + watchedFor);
        }
        const names = await this.#named(context, at);
        this.#seen.clear();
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
            started.push(this.#beaten(context, machine));
        }
        await Promise.all(started);
    }

    async #beaten(context: Context, machine: string): Promise<void> {
        this.#running.add(machine);
        try {
            if (!(await this.#given.stopped(context, machine))) {
                await this.#given.beat(context, machine);
            }
        } catch {
            return;
        } finally {
            this.#running.delete(machine);
        }
    }
}

// value: the beats of the parts the engine holds: each machine the tree names whatever the others answer, then the
// ones the space gives, each beaten on the jobs of every part and the engine's one clock.
export function beatsOf(clock: { readonly now: () => Date }, held: Parts): Beats {
    return new Beats({
        beat: beating(clock, { jobs: held.jobs, machines: held.reached }),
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
