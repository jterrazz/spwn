import { background, withCancel } from '../../../../kernel/confirmation/context.ts';
import { counting } from '../../../../kernel/confirmation/counting.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import type { Changed, Fact, Failed, Found, Good, Kept, Reader, Time } from './fact.ts';
import { datedOf, factOf, unread } from './fact.ts';
import { words } from './words.ts';

// value: the worst wait of the timer, in milliseconds: a Mac that slept counts none of it, so no wait outlives a wake by
// more.
const longest = 60_000;

// value: how long a read is given, in milliseconds, a little less than the call that asked it.
const bound = 29_000;

// value: how old an answer a call may be handed, in milliseconds, whatever its declaration allows: a person who set
// something right outside Spwn and asks again is told so.
const asked = 2000;

// value: how long whoever waits for a word of the engine's own waits, in milliseconds: less than a call is given, so a
// check that never ends is said unread in the list, and never fails the list.
const waited = 25_000;

// value: how long a word of the engine's own is said while no newer one was read: three times what it is worth, itself
// counted as four minutes at least, in seconds by the wall clock. The needs are read every five minutes, so one read that
// fails makes none flicker, nor does the next, and the third says it; a word from before a night's sleep is never said as of now.
const times = 3;
const least = 240;

// value: how many facts the table holds before it lets go of those nobody looks at.
const most = 256;

// value: the one cache of the engine: what each kept read last answered. A read happens when somebody asks or looks,
// one at a time for each fact, and an act writes nothing here: it says what may have changed.
export class Facts {
    readonly #facts = new Map<string, Fact>();
    // value: the life of the engine, which every read runs in, and its end.
    readonly #life = withCancel(background());
    readonly #time: Time;
    readonly #changed: (changed: Changed) => void;
    #rev = 0;
    #disarm: (() => void) | undefined;

    constructor(time: Time, changed: (changed: Changed) => void) {
        this.#time = time;
        this.#changed = changed;
    }

    stale(which: (fact: Fact) => boolean): void {
        this.#time.look.drop();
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

    // invariant: the answer of one machine is never given for another: once the name a fact is read for is of another
    // machine, what the table holds of it is forgotten, whatever acts it names. Answers whether it was.
    async mine(fact: Fact): Promise<boolean> {
        const holder = await fact.whose?.(this.#life[0], fact.raw);
        const another = fact.holder !== undefined && holder !== undefined && holder !== fact.holder;
        if (another) {
            Object.assign(fact, unread(), { turn: fact.turn + 1 });
        }
        fact.holder = holder ?? fact.holder;
        return another;
    }

    // value: the last answer or failure when it is young enough, or that of a read made now, which every asker shares.
    async ask(fact: Fact): Promise<unknown> {
        await this.mine(fact);
        const { turn } = fact;
        const oldest = this.#time.now() - Math.min(asked, fact.fresh.most * 1000);
        const late = (): boolean =>
            fact.read < turn || datedOf(fact) < oldest || datedOf(fact) > this.#time.now();
        if (late()) {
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

    // invariant: who was answered beside the table may hold other words than it, so the next read to begin is told once.
    passed(key: string): void {
        const fact = this.#facts.get(key);
        if (fact !== undefined) {
            fact.beside += 1;
        }
    }

    // invariant: a word young enough is handed at once, and read again behind whoever asks when it is stale. Any other is
    // waited for, within a bound, and one that cannot be read fails: `good` is then what was last read, if anything was.
    async last(fact: Fact): Promise<Failed | Good> {
        const word = this.#worth(fact);
        if (word !== undefined) {
            if (this.#left(fact) <= 0 && !this.#life[0].signal.aborted) {
                fact.reading ??= this.#reading(fact);
            }
            return word;
        }
        const { promise: late, resolve } = Promise.withResolvers<Failed>();
        const drop = this.#time.after(waited, () => {
            const { name } = fact.handler.meta();
            resolve({ failure: this.#time.late(`${name} after ${String(waited)} ms`) });
        });
        try {
            return await Promise.race([this.#anew(fact), late]);
        } finally {
            drop();
        }
    }

    // invariant: a read that was under way may have begun before a sleep, so what it found is read once more. A failure
    // that has just ended answers too, so who is told of it and asks again does not have it read for ever.
    async #anew(fact: Fact): Promise<Failed | Good> {
        const since = this.#time.now() - fact.ended;
        const failing = fact.found.failure !== undefined && fact.read === fact.turn;
        if (!failing || since < 0 || since > asked) {
            await this.#read(fact);
            if (fact.found.failure === undefined && this.#worth(fact) === undefined) {
                await this.#read(fact);
            }
        }
        const { failure } = fact.found;
        return failure === undefined && fact.good !== undefined
            ? fact.good
            : { failure: failure ?? new Error(`${fact.handler.meta().name} has no word`) };
    }

    // value: the last answer that was one, while it may still be said.
    #worth({ fresh, good }: Fact): Good | undefined {
        const age = this.#time.now() - (good?.at ?? Number.NaN);
        return age >= 0 && age <= times * Math.max(least, fresh.most) * 1000 ? good : undefined;
    }

    fact(key: string, raw: string, kept: Kept): Fact {
        const fact = this.#facts.get(key) ?? factOf(key, raw, kept);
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
    // declaration allows, or dated later than now, with what is due within two seconds, so they share one look at the
    // machine; the timer waits for the next one, and never long.
    plan(): void {
        this.#disarm?.();
        this.#disarm = undefined;
        if (this.#life[0].signal.aborted) {
            return;
        }
        const shown = [...this.#facts.values()].filter(({ readers }) => readers.size > 0);
        const due = shown.some((one) => this.#left(one) <= 0) ? asked : 0;
        for (const fact of shown.filter((one) => this.#left(one) <= due)) {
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

    // value: how long what is shown may stay so, in milliseconds: a failure as long as an answer.
    #left(fact: Fact): number {
        const age = this.#time.now() - datedOf(fact);
        return fact.read !== fact.turn || age < 0 ? 0 : fact.fresh.most * 1000 - age;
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
    // that never rests is shown all the same. One whose name went to another machine meanwhile is always made again.
    async #rounds(fact: Fact, last = false): Promise<void> {
        // invariant: a fact of no machine is read within the turn it is asked in, and nothing is once the engine ended.
        if (fact.whose !== undefined) {
            await this.mine(fact);
        }
        if (this.#life[0].signal.aborted) {
            return;
        }
        const { beside, turn } = fact;
        const at = this.#time.now();
        const found = await this.#found(fact);
        const another = fact.whose !== undefined && (await this.mine(fact));
        const again = another || (fact.turn !== turn && !last);
        if (again && !this.#life[0].signal.aborted) {
            await this.#rounds(fact, !another);
            return;
        }
        this.#settle(fact, { at, beside, found, turn });
    }

    // value: what a read found, kept and dated from its start, and told to whoever looks when it says something else.
    #settle(
        fact: Fact,
        { at, beside, found, turn }: Pick<Fact, 'at' | 'beside' | 'found' | 'turn'>,
    ): void {
        const crossed = fact.turn !== turn;
        const said = words(found, crossed);
        const first = fact.rev === 0;
        const other = first || said !== fact.said;
        const owed = beside !== fact.told;
        const good = found.failure === undefined ? { answer: found.answer, at } : fact.good;
        const ended = this.#time.now();
        Object.assign(fact, { at, crossed, ended, found, good, read: turn, said, told: beside });
        if (other || owed) {
            this.#rev += 1;
            fact.rev = this.#rev;
            for (const reader of fact.readers) {
                reader(fact);
            }
        }
        if (other) {
            const { name } = fact.handler.meta();
            this.#changed({ first, name, own: fact.own === true });
        }
    }

    // invariant: a read ends within its bound and with the engine, and one that a part of it said unfinished is a failure.
    async #found({ handler, raw }: Fact): Promise<Found> {
        const [counted, waits, unfinished] = counting(this.#time.look.within(this.#life[0]));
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
