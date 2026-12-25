import type { Fresh, Handler } from '../../../../kernel/call/call.ts';
import { marshal } from '../../../../kernel/call/json.ts';
import { background, withCancel } from '../../../../kernel/confirmation/context.ts';
import { counting } from '../../../../kernel/confirmation/counting.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { from } from '../../../../kernel/failure/mode.ts';

// value: the time as the table reads it, its one timer, a wait that calls back and what drops it, and the failure of a
// read that outlived its bound.
export type Time = {
    readonly after: (ms: number, done: () => void) => () => void;
    readonly late: (about: string) => Error;
    readonly now: () => number;
};

// value: a read the table keeps: its handler, how long its answer is worth showing, and, for one that a folder holds,
// what watches that folder, says when it changed, and answers what stops it.
export type Kept = {
    readonly folder?: ((changed: () => void) => () => void) | undefined;
    readonly fresh: Fresh;
    readonly handler: Handler;
};

// value: what a read found: its answer, or how it failed.
type Found = { readonly answer?: unknown; readonly failure?: FailureError };

// value: a read call and its input. `turn` counts what may have changed it, and `read` is the turn its last read began
// in, so it is stale while the two differ; `at` is when that read began, `crossed` whether an act crossed it, and `rev`
// when its words last changed. `beside` counts the calls answered without the table, and `told` those its words are
// later than.
export type Fact = Kept & {
    at: number;
    beside: number;
    crossed: boolean;
    disarm?: (() => void) | undefined;
    found: Found;
    readonly key: string;
    readonly raw: string;
    read: number;
    readonly readers: Set<Reader>;
    reading?: Promise<void> | undefined;
    rev: number;
    said: string;
    told: number;
    turn: number;
};

// value: who looks at a fact, told when it changes.
type Reader = (fact: Fact) => void;

// value: the worst wait of the timer, in milliseconds: a Mac that slept counts none of it, so no wait outlives a wake by
// more.
const longest = 60_000;

// value: how long a read is given, in milliseconds, a little less than the call that asked it.
const bound = 29_000;

// value: how old an answer a call may be handed, in milliseconds, whatever its declaration allows: a person who set
// something right outside Spwn and asks again is told so.
const asked = 2000;

// value: how many facts the table holds before it lets go of those nobody looks at.
const most = 256;

// invariant: the date an answer carries is no change of it.
function words({ answer, failure }: Found, crossed: boolean): string {
    const dated = typeof answer === 'object' && answer !== null && 'at' in answer;
    const said = dated ? { ...answer, at: '' } : answer;
    return `${String(crossed)} ${failure === undefined ? marshal(said) : failure.message}`;
}

export function touches({ after }: Fresh, act: string): boolean {
    return after.some(
        (one) =>
            one === '*' || one === act || (one.endsWith('.*') && act.startsWith(one.slice(0, -1))),
    );
}

// value: the one cache of the engine: what each kept read last answered. A read happens when somebody asks or looks,
// one at a time for each fact, and an act writes nothing here: it says what may have changed.
export class Facts {
    readonly #facts = new Map<string, Fact>();
    // value: the life of the engine, which every read runs in, and its end.
    readonly #life = withCancel(background());
    readonly #time: Time;
    #rev = 0;
    #disarm: (() => void) | undefined;

    constructor(time: Time) {
        this.#time = time;
    }

    stale(which: (fact: Fact) => boolean): void {
        for (const fact of this.#facts.values()) {
            fact.turn += which(fact) ? 1 : 0;
        }
        this.plan();
    }

    // invariant: a read outlives whoever asked it, and never the engine: its end cancels each read under way, answers
    // once they ended, and none begins after it.
    async end(): Promise<void> {
        const [, cancel] = this.#life;
        cancel();
        this.plan();
        await Promise.all([...this.#facts.values()].map(async ({ reading }) => await reading));
    }

    // value: the last answer when it is young enough, or the one of a read made now, which every other asker shares.
    async ask(fact: Fact): Promise<unknown> {
        const { turn } = fact;
        const oldest = this.#time.now() - Math.min(asked, fact.fresh.most * 1000);
        const late = (): boolean =>
            fact.read < turn || fact.at < oldest || fact.at > this.#time.now();
        if (late() || fact.found.failure !== undefined) {
            await this.#read(fact);
        }
        // invariant: a read that was under way may have begun too long ago to answer this call.
        if (late()) {
            await this.#read(fact);
        }
        if (fact.found.failure !== undefined) {
            throw fact.found.failure;
        }
        return fact.found.answer;
    }

    // invariant: who was answered beside the table may hold other words than it: the next read to begin is told once,
    // though its words be the same.
    passed(key: string): void {
        const fact = this.#facts.get(key);
        if (fact !== undefined) {
            fact.beside += 1;
        }
    }

    fact(key: string, raw: string, kept: Kept): Fact {
        const found = this.#facts.get(key);
        const unread = {
            at: 0,
            beside: 0,
            crossed: false,
            found: {},
            read: -1,
            readers: new Set<Reader>(),
            rev: 0,
            said: '',
            told: 0,
        };
        const fact = found ?? { ...kept, ...unread, key, raw, turn: 0 };
        this.#facts.delete(key);
        this.#facts.set(key, fact);
        return fact;
    }

    // invariant: what an act may have changed since it was read is shown stale, and told again once read, though its
    // words be the same.
    look(fact: Fact, reader: Reader): void {
        if (fact.read !== fact.turn) {
            Object.assign(fact, { crossed: true, said: '' });
        }
        fact.disarm ??= fact.folder?.(() => {
            this.stale((one) => one === fact);
        });
        fact.readers.add(reader);
    }

    leave(reader: Reader): void {
        for (const fact of this.#facts.values()) {
            if (fact.readers.delete(reader) && fact.readers.size === 0) {
                fact.disarm?.();
                fact.disarm = undefined;
            }
        }
        this.plan();
    }

    // invariant: nothing nobody looks at is read here. What is shown is read when it is stale, older than its
    // declaration allows, or dated later than now; the timer waits for the next one, and never long.
    plan(): void {
        this.#disarm?.();
        this.#disarm = undefined;
        if (this.#life[0].signal.aborted) {
            return;
        }
        const shown = [...this.#facts.values()].filter(({ readers }) => readers.size > 0);
        for (const fact of shown.filter((one) => this.#left(one) <= 0)) {
            fact.reading ??= this.#reading(fact);
        }
        const waits = shown.filter(({ reading }) => reading === undefined);
        if (waits.length > 0) {
            const next = Math.min(longest, ...waits.map((fact) => this.#left(fact)));
            this.#disarm = this.#time.after(next, () => {
                this.plan();
            });
        }
    }

    // value: how long what is shown may stay so, in milliseconds: a failure no longer than a minute.
    #left({ at, found, fresh, read, turn }: Fact): number {
        const age = this.#time.now() - at;
        const worth = fresh.most * 1000;
        const kept = found.failure === undefined ? worth : Math.min(longest, worth);
        return read !== turn || age < 0 ? 0 : kept - age;
    }

    async #read(fact: Fact): Promise<void> {
        this.#life[0].signal.throwIfAborted();
        fact.reading ??= this.#reading(fact);
        await fact.reading;
    }

    async #reading(fact: Fact): Promise<void> {
        try {
            await this.#rounds(fact);
        } finally {
            fact.reading = undefined;
            this.#trim();
            this.plan();
        }
    }

    // invariant: a read an act crossed is made once more; crossed again, its answer is kept and said stale, so a fact
    // that never rests is shown all the same.
    async #rounds(fact: Fact, last = false): Promise<void> {
        const { beside, turn } = fact;
        const at = this.#time.now();
        const found = await this.#found(fact);
        if (fact.turn !== turn && !last && !this.#life[0].signal.aborted) {
            await this.#rounds(fact, true);
            return;
        }
        const crossed = fact.turn !== turn;
        const said = words(found, crossed);
        const changed = fact.rev === 0 || said !== fact.said || beside !== fact.told;
        Object.assign(fact, { at, crossed, found, read: turn, said, told: beside });
        if (changed) {
            this.#rev += 1;
            fact.rev = this.#rev;
            for (const reader of fact.readers) {
                reader(fact);
            }
        }
    }

    // invariant: a read is nobody's in particular: it outlives whoever asked it, ends within its bound and with the engine, and one that a
    // part of it said unfinished is a failure.
    async #found({ handler, raw }: Fact): Promise<Found> {
        const [counted, waits, unfinished] = counting(this.#life[0]);
        const [context, cancel] = withCancel(counted);
        const { promise: late, reject } = Promise.withResolvers<never>();
        const drop = this.#time.after(bound, () => {
            reject(this.#time.late(`${handler.meta().name} after ${String(bound)} ms: ${waits()}`));
        });
        try {
            const answer = await Promise.race([handler.invoke(context, raw), late]);
            const why = unfinished();
            return why === undefined ? { answer } : { failure: from(why) };
        } catch (error) {
            return { failure: from(unfinished() ?? error) };
        } finally {
            drop();
            cancel();
        }
    }

    // invariant: the table is bounded: the fact asked longest ago that nobody looks at is let go first.
    #trim(): void {
        for (const [key, { readers, reading }] of this.#facts) {
            if (this.#facts.size > most && readers.size === 0 && reading === undefined) {
                this.#facts.delete(key);
            }
        }
    }
}
