import type { Fresh, Handler } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import type { Look } from './look.ts';

// value: the time as the table reads it, its one timer, a wait that calls back and what drops it, the failure of a read
// that outlived its bound, and the look at the machines its reads share.
export type Time = {
    readonly after: (ms: number, done: () => void) => () => void;
    readonly late: (about: string) => Error;
    readonly look: Look;
    readonly now: () => number;
};

// value: what the table reads: its name, and what reads it for an input as it is written.
type Reading = {
    readonly invoke: (context: Context, raw: string) => Promise<unknown>;
    readonly meta: () => { readonly name: string };
};

// value: whose answer a read gives for an input as it is written: what tells the machine it names from another made
// since under that name, '' for a read of no machine, and none when it cannot be told now.
export type Whose = (context: Context, raw: string) => Promise<string | undefined>;

// value: what watches the folder an answer is held in, says when it changed, and answers what stops it. `since` is when
// the answer shown was read, none when it is read again anyway: what changed after it is said as soon as it is looked at.
export type Folder = (changed: () => void, since?: number) => () => void;

// value: a read the table keeps: its handler, how long its answer is worth showing, and, for one that a folder holds,
// what watches that folder.
export type Kept = {
    readonly folder?: Folder | undefined;
    readonly fresh: Fresh;
    readonly handler: Reading;
    // value: a read of the engine's own, which no watch names.
    readonly own?: true;
    // value: what reads again only what those acts may have changed of the last answer, and the acts that do so.
    readonly partly?: (context: Context, raw: string, acts: readonly string[]) => Promise<unknown>;
    readonly settledBy?: readonly string[] | undefined;
    readonly whose?: undefined | Whose;
};

// value: a kept read that is a call of the program, which a watch may name.
export type Call = Omit<Kept, 'handler' | 'own' | 'partly' | 'settledBy'> & {
    readonly handler: Handler;
};

// value: what a read found: its answer, or how it failed, and whether a slow guest cut it, whatever it made of that.
export type Found = {
    readonly answer?: unknown;
    readonly cut?: boolean;
    readonly failure?: FailureError;
};

// value: an answer that was one, and when its read began, by the wall clock.
export type Good = { readonly answer: unknown; readonly at: number };

// value: why a read of the engine's own has no answer fit to say.
export type Failed = { readonly failure: Error };

// value: a read call and its input. `turn` counts what may have changed it, and `read` is the turn its last read began
// in, so it is stale while the two differ; `at` is when that read began, `ended` when it ended, `crossed` whether an act
// crossed it, `good` the last answer that was one, `holder` whose answer it is, and `rev` when its words last changed.
// `handed` ends once every reader was handed its last change, `beside` counts the calls answered without the table, and
// `told` those its words are later than. `acts` are those that changed a part of the last answer since it was read, none
// when the whole of it is to be read again. `cut` is set once a slow guest cut it: owed one more asking, or asked since.
export type Fact = Kept & {
    acts?: readonly string[] | undefined;
    at: number;
    beside: number;
    crossed: boolean;
    cut?: 'asked' | 'owed' | undefined;
    disarm?: (() => void) | undefined;
    ended: number;
    found: Found;
    handed?: Promise<unknown> | undefined;
    good?: Good | undefined;
    holder?: string | undefined;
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

// value: what the engine is told of a fact whose words changed: its read, whether that is the engine's own, and whether
// it was never read before.
export type Changed = { readonly first: boolean; readonly name: string; readonly own: boolean };

// value: who looks at a fact, told when it changes; its answer ends once it was handed what the fact is.
export type Reader = (fact: Fact) => Promise<unknown>;

// value: what the table holds of a fact before it is read.
export function unread(): Pick<
    Fact,
    'acts' | 'at' | 'crossed' | 'ended' | 'found' | 'good' | 'read' | 'rev' | 'said'
> {
    const never = { acts: undefined, at: 0, crossed: false, ended: 0, read: -1, rev: 0, said: '' };
    return { ...never, found: {}, good: undefined };
}

// invariant: a failure is dated from its end, so a read that hangs until its bound is not made again at once.
export const datedOf = ({ at, ended, found }: Pick<Fact, 'at' | 'ended' | 'found'>): number =>
    found.failure === undefined ? at : ended;

// value: how long a failure somebody watches may wait to be asked again, in seconds: what caused it can end with no act
// of Spwn to say so, and a read worth a day would stay failed that long on an open page.
const failing = 300;

// value: how long what was read may be shown, in milliseconds.
export const lastingOf = ({
    found,
    fresh,
    readers,
}: Pick<Fact, 'found' | 'fresh' | 'readers'>): number =>
    (found.failure === undefined || readers.size === 0
        ? fresh.most
        : Math.min(fresh.most, failing)) * 1000;

// value: how long a word of the engine's own is said while no newer one was read: three times what it is worth, itself
// counted as four minutes at least, in seconds by the wall clock. The needs are read every five minutes, so one read that
// fails makes none flicker, nor does the next, and the third says it; a word from before a night's sleep is never said as of now.
const times = 3;
const least = 240;

// value: the last answer that was one, while it may still be said.
export function worthOf({ fresh, good }: Fact, now: number): Good | undefined {
    const age = now - (good?.at ?? Number.NaN);
    return age >= 0 && age <= times * Math.max(least, fresh.most) * 1000 ? good : undefined;
}

// value: how long what is shown may stay so, in milliseconds.
export function leftOf(fact: Fact, now: number): number {
    const age = now - datedOf(fact);
    return fact.read !== fact.turn || age < 0 ? 0 : lastingOf(fact) - age;
}

// value: the acts a read asks again for alone, none for one of the whole: what acts changed a part of, unless it grew
// too old meanwhile.
export function partOf(fact: Fact, now: number): readonly string[] | undefined {
    const { acts = [], at } = fact;
    const age = now - at;
    return acts.length > 0 && age >= 0 && age < lastingOf(fact) ? acts : undefined;
}

// value: a fact nobody read, looked at nor changed yet.
export const factOf = (key: string, raw: string, kept: Kept): Fact => ({
    ...kept,
    ...unread(),
    beside: 0,
    key,
    raw,
    readers: new Set<Reader>(),
    told: 0,
    turn: 0,
});

export function touches({ after }: Fresh, act: string): boolean {
    return after.some(
        (one) =>
            one === '*' || one === act || (one.endsWith('.*') && act.startsWith(one.slice(0, -1))),
    );
}

// value: whether an answer stands on that read: only one its declaration names whole, since a family is its acts.
export function standsOn({ after }: Fresh, read: string): boolean {
    return after.includes(read);
}
