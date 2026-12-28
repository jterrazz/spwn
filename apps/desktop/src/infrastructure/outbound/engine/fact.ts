import type { Pending, Read } from '../../../application/fleet/read.ts';
import type { Change } from './changed.ts';
import { settledBy } from './fleet/asked.ts';
import { unreadOf } from './unread.ts';
import { breaking } from './watched.ts';
import type { Told } from './watched.ts';

type Stop = () => void;
type Input = Readonly<Record<string, unknown>>;

/**
 * A read the engine keeps: its call, its input and what it reads. `acted`, every act of this window waits for it to be
 * read again; `loose`, it is private, and nothing holds it once no page shows it; `quiet`, the page says no wait of it.
 */
export type Wanted = {
    readonly acted?: true;
    readonly call: string;
    readonly input: Input;
    readonly loose?: true;
    readonly quiet?: true;
    readonly what: string;
};

export type Held = { readonly answer: unknown; readonly at: number };

// value: one fact as the window holds it: its last answer, the revision told with it, whether that answer is true now,
// value: from which instant a telling makes it so, and what its readers were last told. `asking` is when it was last
// value: asked by its call, `answered` the same of the answer held, and `own` whether it is only read again after an act
// value: of this window. `broken`, when a failure the watch told since `asking` was read. `loud`, how many of its readers
// value: have its waits said.
export type Fact = {
    answered: number | undefined;
    asking: number;
    readonly breaks: ReturnType<typeof breaking>;
    readonly readers: Set<(read: Read<unknown>) => void>;
    // value: hears each answer the engine says is true now, for the one read kept on this Mac.
    readonly learned?: (held: Held) => void;
    readonly wanted: Wanted;
    ask: Stop;
    broken: number | undefined;
    failed: boolean;
    held: Held | undefined;
    loud: number;
    now: Read<unknown>;
    own: boolean;
    rev: number;
    settled: boolean;
    since: number;
};

const nothing = (): undefined => undefined;

export function factOf(wanted: Wanted, held?: Held, learned?: Fact['learned']): Fact {
    return {
        answered: undefined,
        ask: nothing,
        asking: 0,
        breaks: breaking(),
        broken: undefined,
        failed: false,
        held,
        ...(learned === undefined ? {} : { learned }),
        loud: 0,
        now: { kind: 'waiting' },
        own: false,
        readers: new Set(),
        rev: 0,
        settled: false,
        since: 0,
        wanted,
    };
}

function say(fact: Fact, read: Read<unknown>): void {
    fact.now = read;
    for (const reader of fact.readers) {
        reader(read);
    }
}

// invariant: a value held stays, as old as it is, with why it is not read now; only a fact never read says that alone.
export function doubt(fact: Fact, refresh?: Pending, own = false): void {
    fact.settled = false;
    fact.own = own;
    if (fact.held !== undefined) {
        say(fact, {
            ...fact.held,
            kept: true,
            kind: 'read',
            value: fact.held.answer,
            ...(own && { own }),
            ...(refresh && { refresh }),
        });
    } else if (refresh !== undefined) {
        say(fact, refresh);
    }
}

export function learn(fact: Fact, held: Held, settled: boolean): void {
    fact.held = held;
    fact.failed = false;
    fact.settled ||= settled;
    fact.own &&= !fact.settled;
    if (fact.settled) {
        fact.learned?.(held);
    }
    say(fact, {
        at: held.at,
        kept: !fact.settled,
        kind: 'read',
        value: held.answer,
        ...(fact.own && { own: true }),
    });
}

export const isUnread = ({ now }: Fact): boolean =>
    now.kind === 'unread' || (now.kind === 'read' && now.refresh?.kind === 'unread');

// value: a press that asks again once, however often it is pressed.
export function pressed(again: () => void): () => void {
    let over = false;
    return () => {
        if (!over) {
            over = true;
            again();
        }
    };
}

// value: what one asking of a fact became, for all who read it.
export function told(fact: Fact, one: Told, at: number, retry: Stop): void {
    if (one.kind === 'answer') {
        fact.breaks.clear();
        learn(fact, { answer: one.answer, at }, true);
    } else if (one.kind === 'failure') {
        // invariant: a failure is what this fact says now: what it said before stays old, and is asked for whole again. A
        // invariant: private one is not kept.
        fact.failed = true;
        fact.held = fact.wanted.loose === true ? undefined : fact.held;
        const said = unreadOf(one, fact.wanted.what);
        doubt(fact, settledBy(one.failure.code) ?? { kind: 'unread', retry, said });
    } else {
        doubt(fact, { kind: 'unread', retry, said: unreadOf(one, fact.wanted.what) });
    }
}

// value: whether something read then was read before that instant, by a clock not set back since.
const isBefore = (at: number, then: number | undefined, now: number): then is number =>
    then !== undefined && at < then && then <= now;

// value: what a telling read before the call ended leaves of the fact. The call may have been told a read older than that
// value: one, so a last word that is not what the call said has the fact asked again; one no longer true waits for its next.
function passed(fact: Fact, { stale, told: { kind } }: Change['facts'][number], ended: number) {
    if (stale && !fact.failed) {
        doubt(fact, undefined, fact.own);
    }
    const isKept = kind === 'answer' ? fact.settled : fact.failed;
    fact.failed ||= kind !== 'answer';
    return stale || isKept || fact.asking > ended;
}

// invariant: one order for every road into a fact. A telling goes by its revision; an answer to the call carries none and
// invariant: stands at the instant it was asked. Of the two the one read later stays: a telling read before an answer is
// invariant: dropped, and a call still open when an answer read since is told is hung up. A clock set back orders nothing.
// invariant: It says whether that leaves the fact with its answer: one dropped for an answer no longer true has it asked.
// invariant: A failure read before what is asked now is not said over that wait, and one read since hangs up nothing: its
// invariant: next try is still made, and only an answer it would give of before that failure is not heard (`isOutdone`).
export function tells(fact: Fact, one: Change['facts'][number], now: number, retry: Stop): boolean {
    if (one.rev < fact.rev) {
        return true;
    }
    const at = Math.min(one.at, now);
    fact.rev = one.rev;
    fact.settled &&= !one.stale;
    if (isBefore(at, fact.answered, now)) {
        return passed(fact, one, fact.answered);
    }
    fact.answered = undefined;
    if (one.told.kind !== 'answer' && isBefore(at, fact.asking, now)) {
        // invariant: the engine's last word is then a failure, so what is held is never taken for it once the call is cut.
        fact.failed = true;
        return true;
    }
    if (one.told.kind === 'answer') {
        if (at >= fact.asking) {
            fact.ask();
        }
        fact.breaks.clear();
        learn(fact, { answer: one.told.answer, at }, !one.stale && at >= Math.min(fact.since, now));
    } else {
        fact.broken = at;
        told(fact, one.told, at, retry);
    }
    return true;
}

// value: whether the watch told a failure read since this fact was last asked by its call.
export const isOutdone = ({ asking, broken }: Fact, now: number): boolean =>
    broken !== undefined && asking <= broken && broken <= now;

// value: whether what is held is the last thing the engine said of the fact.
export const isHeld = ({ failed, held }: Fact): boolean => held !== undefined && !failed;

// invariant: the fact an act of this window waits for is read again each time it is shown; any other is left to the
// invariant: watch, unless what is held is older than the last time it was asked for, which only a read since can end.
export const isLeft = (fact: Fact): boolean =>
    fact.wanted.acted !== true &&
    isHeld(fact) &&
    fact.rev > 0 &&
    (fact.held?.at ?? 0) >= fact.since;

// value: the facts of the first message, by the keys the engine names them in the order they were asked.
export function named(
    { facts, keys = [], whole }: Change,
    order: readonly Fact[],
    all: ReadonlyMap<string, Fact>,
): [string, Fact][] {
    // invariant: a revision is of one run of the engine: that of a fact it was not asked of says nothing to it.
    for (const fact of whole ? all.values() : []) {
        fact.rev = order.includes(fact) ? fact.rev : 0;
    }
    return keys.flatMap((key, at) => {
        const fact = order[at];
        if (fact === undefined) {
            return [];
        }
        // invariant: a revision this engine never told says nothing: what is held stays, dated, until it is told.
        if (whole && fact.rev > 0) {
            fact.rev = 0;
            if (!fact.settled || fact.answered === undefined) {
                doubt(fact);
            }
        }
        const isTold = facts.some((one) => one.key === key);
        if (!isTold && fact.held !== undefined && isLeft(fact)) {
            learn(fact, fact.held, true);
        }
        return [[key, fact]];
    });
}
