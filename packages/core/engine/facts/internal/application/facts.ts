import { asLook, background, withCancel } from '../../../../kernel/confirmation/context.ts';
import type { Changed, Fact, Failed, Good, Kept, Reader, Time } from './fact.ts';
import { factOf, leftOf, partOf, unread, worthOf } from './fact.ts';
import { finding, patiently } from './finding.ts';
import { words } from './words.ts';

// value: the worst wait of the timer, in milliseconds: a Mac that slept counts none of it, so no wait outlives a wake by
// more.
const longest = 60_000;

// value: how old an answer a call may be handed, in milliseconds, whatever its declaration allows: a person who set
// something right outside Spwn and asks again is told so.
const asked = 2000;

// value: how long whoever waits for a word of the engine's own waits, in milliseconds: less than a call is given, so a
// check that never ends is said unread in the list, and never fails the list.
const waited = 25_000;

// value: how many facts the table holds before it lets go of those nobody looks at.
const most = 256;

// value: the one cache of the engine: what each kept read last answered. A read happens when somebody asks or looks,
// one at a time for each fact, and an act writes nothing here: it says what may have changed.
export class Facts {
    readonly #facts = new Map<string, Fact>();
    // value: the life of the engine, which every read runs in as a look, and its end.
    readonly #life = withCancel(asLook(background()));
    readonly #time: Time;
    readonly #changed: (changed: Changed, holder: string | undefined) => void;
    #rev = 0;
    #disarm: (() => void) | undefined;

    constructor(time: Time, changed: (changed: Changed, holder: string | undefined) => void) {
        this.#time = time;
        this.#changed = changed;
    }

    stale(which: (fact: Fact) => boolean): void {
        this.#time.look.drop();
        for (const fact of [...this.#facts.values()].filter(which)) {
            fact.turn += 1;
            fact.acts = undefined;
        }
        this.plan();
    }

    // invariant: what an act settled is read again before it answers, that part alone, so nobody is told what it ended.
    // What was to be read whole still is.
    async settle(which: (fact: Fact) => boolean, act: string): Promise<void> {
        const touched = [...this.#facts.values()].filter(which);
        this.#time.look.drop();
        for (const fact of touched) {
            fact.turn += 1;
            fact.acts &&= [...fact.acts, act];
        }
        await Promise.all(
            touched.map(async (fact) => {
                await this.#read(fact);
            }),
        );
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

    // value: the last answer or failure, when its read began soon enough, or that of a read made now, which askers share.
    async ask(fact: Fact): Promise<unknown> {
        const since = this.#time.now();
        await this.mine(fact);
        const { turn } = fact;
        const oldest = this.#time.now() - Math.min(asked, fact.fresh.most * 1000);
        const late = () => fact.read < turn || fact.at < oldest || fact.at > this.#time.now();
        if (late()) {
            await this.#read(fact);
        }
        // invariant: a read under way may have begun too long ago to answer this call, by its answer or by its failure.
        if (late()) {
            await patiently(this.#time, fact, since, this.#read(fact));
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

    // invariant: a word young enough is handed at once, and read again behind whoever asks when it is stale: never one
    // an act settled since, whose part alone is read first. Any other is waited for, within a bound, and one that cannot be read fails: `good` is then what was last read, if anything was.
    async last(fact: Fact): Promise<Failed | Good> {
        const word = worthOf(fact, this.#time.now());
        if (word !== undefined && !((fact.acts ?? []).length > 0)) {
            if (leftOf(fact, this.#time.now()) <= 0 && !this.#life[0].signal.aborted) {
                fact.reading ??= this.#reading(fact);
            }
            return word;
        }
        const { promise: late, resolve } = Promise.withResolvers<Failed>();
        const drop = this.#time.after(waited, () => {
            const seconds = String(waited / 1000);
            resolve({ failure: this.#time.late(`it was not read within ${seconds} seconds`) });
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
            if (fact.found.failure === undefined && worthOf(fact, this.#time.now()) === undefined) {
                await this.#read(fact);
            }
        }
        const { failure } = fact.found;
        return failure === undefined && fact.good !== undefined
            ? fact.good
            : { failure: failure ?? new Error(`${fact.handler.meta().name} has no word`) };
    }

    fact(key: string, raw: string, kept: Kept): Fact {
        const fact = this.#facts.get(key) ?? factOf(key, raw, kept);
        this.#facts.delete(key);
        this.#facts.set(key, fact);
        return fact;
    }

    // invariant: a read a slow guest cut is asked again once until it answers: always slow, it keeps its usual pace.
    async again(): Promise<void> {
        const owed = [...this.#facts.values()].filter(({ cut }) => cut === 'owed');
        const asking = owed.map(async (fact) => {
            await this.#read(fact);
        });
        await Promise.allSettled(asking);
    }

    // value: ends once what is shown of those facts was read again and handed to whoever looks.
    async shown(which: (fact: Fact) => boolean): Promise<void> {
        const seen = [...this.#facts.values()].filter((one) => one.readers.size > 0);
        await Promise.all(
            seen.filter(which).map(async (fact) => {
                await fact.reading;
                await fact.handed;
            }),
        );
    }

    // invariant: what an act may have changed since it was read is shown stale, and told again once read, though its
    // words be the same.
    look(fact: Fact, reader: Reader): void {
        const old = fact.read !== fact.turn;
        if (old) {
            Object.assign(fact, { crossed: true, said: '' });
        }
        const changed = (): void => {
            this.stale((one) => one === fact);
        };
        fact.disarm ??= fact.folder?.(changed, old ? undefined : fact.ended);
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
        const due = shown.some((one) => leftOf(one, this.#time.now()) <= 0) ? asked : 0;
        for (const fact of shown.filter((one) => leftOf(one, this.#time.now()) <= due)) {
            fact.reading ??= this.#reading(fact);
        }
        const waits = shown.filter(({ reading }) => reading === undefined);
        if (waits.length > 0) {
            const next = Math.min(longest, ...waits.map((fact) => leftOf(fact, this.#time.now())));
            this.#disarm = this.#time.after(next, () => {
                this.plan();
            });
        }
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
        const part = partOf(fact, this.#time.now());
        const at = part === undefined ? this.#time.now() : fact.at;
        const found = await finding(this.#life[0], this.#time, fact, part);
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
        // invariant: a part is asked again alone of an answer that was one, and dated from the whole.
        const settled = found.failure === undefined;
        const acts = settled && crossed ? fact.acts : settled ? [] : undefined;
        const cut = found.cut === true ? (fact.cut === undefined ? 'owed' : 'asked') : undefined;
        const kept = { acts, at, crossed, cut, ended: this.#time.now(), found, good, said };
        Object.assign(fact, { ...kept, read: turn, told: beside });
        if (other || owed) {
            this.#rev += 1;
            fact.rev = this.#rev;
            fact.handed = Promise.all([...fact.readers].map(async (reader) => await reader(fact)));
        }
        if (other) {
            const { name } = fact.handler.meta();
            this.#changed({ first, name, own: fact.own === true }, fact.holder);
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
