import type { Pending, Read } from '../../../application/fleet/read.ts';
import type { Change } from './changed.ts';
import { OLDER, unreadOf } from './fleet/asked.ts';
import refusals from './fleet/refusals.generated.json' with { type: 'json' };
import { breaking } from './watched.ts';
import type { Told } from './watched.ts';

type Stop = () => void;
type Input = Readonly<Record<string, unknown>>;

/** A read the engine keeps: its call, its input, what it reads, and the acts whose answer has it read again. */
export type Wanted = {
    readonly after: 'every' | ReadonlySet<string>;
    readonly call: string;
    readonly input: Input;
    readonly what: string;
};

type Held = { readonly answer: unknown; readonly at: number };

// value: one fact as the window holds it: its last answer, the revision told with it, whether that answer is true now,
// value: from which instant a telling makes it so, and what its readers were last told.
export type Fact = {
    readonly breaks: ReturnType<typeof breaking>;
    readonly readers: Set<(read: Read<unknown>) => void>;
    readonly wanted: Wanted;
    ask: Stop;
    held: Held | undefined;
    now: Read<unknown>;
    rev: number;
    settled: boolean;
    since: number;
};

const nothing = (): undefined => undefined;

export function factOf(wanted: Wanted, held?: Held): Fact {
    return {
        ask: nothing,
        breaks: breaking(),
        held,
        now: { kind: 'waiting' },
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
export function doubt(fact: Fact, refresh?: Pending): void {
    fact.settled = false;
    if (fact.held !== undefined) {
        say(fact, {
            ...fact.held,
            kept: true,
            kind: 'read',
            value: fact.held.answer,
            ...(refresh && { refresh }),
        });
    } else if (refresh !== undefined) {
        say(fact, refresh);
    }
}

export function learn(fact: Fact, held: Held, settled: boolean): void {
    fact.held = held;
    fact.settled ||= settled;
    say(fact, { at: held.at, kept: !fact.settled, kind: 'read', value: held.answer });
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
        fact.settled = false;
        // invariant: a failure is what this fact says now: what it said before is asked for whole again.
        fact.held = undefined;
        const older = one.failure.code === refusals.unknownCall;
        const said = unreadOf(one, fact.wanted.what);
        say(fact, older ? OLDER : { kind: 'unread', retry, said });
    } else {
        doubt(fact, { kind: 'unread', retry, said: unreadOf(one, fact.wanted.what) });
    }
}

// invariant: the fact every act changes is read again each time it is shown; any other held is left to the watch.
export const isLeft = ({ held, rev, wanted }: Fact): boolean =>
    wanted.after !== 'every' && held !== undefined && rev > 0;

// value: the facts of the first message, by the keys the engine names them in the order they were asked.
export function named(
    { facts, keys = [], whole }: Change,
    order: readonly Fact[],
): [string, Fact][] {
    return keys.flatMap((key, at) => {
        const fact = order[at];
        if (fact === undefined) {
            return [];
        }
        // invariant: a revision this engine never told says nothing: what is held stays, dated, until it is told.
        if (whole && fact.rev > 0) {
            fact.rev = 0;
            doubt(fact);
        }
        const isTold = facts.some((one) => one.key === key);
        if (!isTold && fact.held !== undefined && isLeft(fact)) {
            learn(fact, fact.held, fact.held.at >= fact.since);
        }
        return [[key, fact]];
    });
}
