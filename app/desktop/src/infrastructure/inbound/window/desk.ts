import type { Action, Asked, Navigation, PageRead } from '@spwn/core/extension/display';

import type {
    Acted,
    Confirmed,
    Engine,
    EngineLine,
    Space,
} from '../../../application/gateway/engine.ts';
import type { Shell } from '../../../application/gateway/shell.ts';
import type { Begin, Work } from '../../../application/gateway/work.ts';
import { beneath, kept, opened, over, restored } from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import { drafted } from './drafted.ts';
import { called, given } from './formed.ts';
import type { Act } from './moves.ts';
import { reader, under, UNREAD } from './reader.ts';
import type { Reader } from './reader.ts';

/**
 * What the window says of the last declared button pressed: nothing yet; or what its call became, `done` or
 * `refused`, in the engine's sentence.
 */
export type Told = {
    readonly says: string;
    readonly state: 'done' | 'none' | 'refused';
};

/** A declared button that makes a call. */
export type Calling = Extract<Action, { readonly kind: 'call' }>;

/**
 * A sheet asked again after the engine refused what it was answered: the `values` typed in it, by input, the
 * refusal's sentence, and the `field` it names, when one.
 */
export type Retyped = {
    readonly field?: string;
    readonly values: Readonly<Record<string, string>>;
    readonly why: string;
};

/**
 * What the desktop draws: the line of the engine, its navigation, where the desktop is, the open page as read and
 * what was `asked` of it, the page `beneath` it as read while the open one is drawn over another, the call that is
 * `asking` to be confirmed, what its sheet was answered and `retyped` when it is asked again, the calls still
 * `pending`, and what the last one became.
 */
export type Held = {
    readonly asked: Asked;
    readonly asking: Calling | undefined;
    readonly beneath: PageRead | undefined;
    readonly line: EngineLine;
    readonly navigation: Navigation<Space>;
    readonly pending: readonly string[];
    readonly read: PageRead;
    readonly retyped: Retyped | undefined;
    readonly state: Navigated;
    readonly told: Told;
};

/**
 * The desk the frame is drawn from: what it holds now, a move, a declared button pressed, the `answer` of the sheet
 * a call asked, which is what was confirmed or nothing when the sheet was left, one thing picked of what a page is
 * asked, the open page read `again`, who is told when it changes, and its end.
 */
export type Desk = {
    readonly act: Act;
    readonly again: () => void;
    readonly answer: (confirmed: Confirmed | undefined) => void;
    readonly close: () => void;
    readonly held: () => Held;
    readonly make: (action: Action) => void;
    readonly pick: (which: keyof Asked, id: string) => void;
    readonly watch: (told: () => void) => () => void;
};

/** The line held until the engine says its first: nothing was heard yet. */
export const WAITING: EngineLine = { state: 'connecting' };

// value: what is said of a declared button before any is pressed.
const SILENT: Told = { says: '', state: 'none' };

function settled(outcome: Acted): Told {
    return outcome.state === 'done'
        ? { says: outcome.says, state: 'done' }
        : { says: outcome.why, state: 'refused' };
}

type Holding = {
    readonly begin: Begin;
    readonly hold: (next: Held) => void;
    readonly now: () => Held;
};

type Made = { readonly action: Calling; readonly confirmed: Confirmed };

// value: what a sheet that typed was answered, by the input of each field, when it typed: the name under the input
// value: its call asks, and what its further fields held beside it.
function typedIn(made: Made): Readonly<Record<string, string>> | undefined {
    const { action, confirmed } = made;
    if (confirmed.kind !== 'name' || action.target !== undefined || action.asks.kind !== 'name') {
        return undefined;
    }
    return { ...confirmed.also, [action.asks.input]: confirmed.name };
}

// invariant: a call is pending from the moment it is made to the engine's answer, and what it became is held once
// invariant: it answers. It carries what the owner confirmed. A call that made something to look at opens its page,
// invariant: which says what was made in place of the window. A call whose sheet typed what it is made with, refused
// invariant: while the desktop stayed on its page and no other sheet asks, is asked again in its sheet, what was
// invariant: typed kept and the refusal drawn there, so nothing is typed twice (plan amendment 135, N6).
async function calling(
    engine: Engine,
    act: Act,
    made: Made,
    { hold, now }: Holding,
): Promise<void> {
    const name = called(made.action);
    const { page } = now().state;
    hold({
        ...now(),
        asking: undefined,
        pending: [...now().pending, name],
        retyped: undefined,
        told: SILENT,
    });
    const outcome = await engine.act({
        arguments: given(made.action, made.confirmed),
        call: made.action.call,
        confirmed: made.confirmed,
        ...(made.action.target === undefined ? {} : { target: made.action.target }),
    });
    const pending = now().pending.filter((each) => each !== name);
    const values = typedIn(made);
    if (
        outcome.state === 'refused' &&
        values !== undefined &&
        now().asking === undefined &&
        now().state.page === page
    ) {
        hold({
            ...now(),
            asking: made.action,
            pending,
            retyped: {
                values,
                why: outcome.why,
                ...('field' in outcome ? { field: outcome.field } : {}),
            },
            told: SILENT,
        });
        return;
    }
    hold({ ...now(), pending, told: settled(outcome) });
    const to = outcome.state === 'done' ? outcome.opens : undefined;
    if (to !== undefined) {
        act((state) => opened(state, to));
    }
}

// invariant: a button that opens a page moves the desktop there and calls nothing. A call that asks nothing is made
// invariant: at once; one that asks is held as the question of a sheet, and is not made until the owner answers it.
function making(engine: Engine, act: Act, holding: Holding): Desk['make'] {
    return (action) => {
        if (action.kind === 'open') {
            act((state) => opened(state, action.page));
            return;
        }
        if (action.asks.kind === 'none') {
            holding.begin(async () => {
                await calling(engine, act, { action, confirmed: { kind: 'none' } }, holding);
            });
            return;
        }
        holding.hold({ ...holding.now(), asking: action, retyped: undefined, told: SILENT });
    };
}

// invariant: the answer of a sheet makes the call it asked about, with what was confirmed; leaving the sheet makes
// invariant: nothing. An answer with no question held does nothing.
function answering(engine: Engine, act: Act, holding: Holding): Desk['answer'] {
    return (confirmed) => {
        const action = holding.now().asking;
        if (action === undefined) {
            return;
        }
        if (confirmed === undefined) {
            holding.hold({ ...holding.now(), asking: undefined, retyped: undefined });
            return;
        }
        holding.begin(async () => {
            await calling(engine, act, { action, confirmed }, holding);
        });
    };
}

// invariant: a move inside the open page keeps what was read and picked; a move to another reads it, asked nothing,
// invariant: and leaves the question of a sheet behind.
function moved(held: Held, next: Navigated, reading: Reader, below: Reader): Held {
    if (next.page === held.state.page) {
        return { ...held, state: next };
    }
    const read = reading.turn(next.page, {});
    return {
        ...held,
        asked: {},
        asking: undefined,
        beneath: under(next, below),
        read,
        retyped: undefined,
        state: next,
        told: SILENT,
    };
}

// invariant: an answer is held under the page it is for: the open one, or the one beneath it while the open page is
// invariant: drawn over another. An answer for a page that was left is never held.
function readers(
    engine: Engine,
    { hold, now }: Holding,
): { readonly below: Reader; readonly reading: Reader } {
    return {
        below: reader(engine, (page, read) => {
            if (over(now().state.page) && beneath(now().state) === page) {
                hold({ ...now(), beneath: read });
            }
        }),
        reading: reader(engine, (page, read) => {
            if (now().state.page === page) {
                hold({ ...now(), read });
            }
        }),
    };
}

function started(shell: Shell): Held {
    return {
        asked: {},
        asking: undefined,
        beneath: undefined,
        line: WAITING,
        navigation: drafted({ agent: [], machine: [], os: [] }),
        pending: [],
        read: UNREAD,
        retyped: undefined,
        state: restored(shell.kept()),
        told: SILENT,
    };
}

/**
 * The desk of one engine and one shell: it starts where the shell kept the desktop, follows the line and the
 * navigation of the engine, reads the open page, under the span and the scope picked on it, and with it the one
 * beneath when the open page is drawn over another, and hands the shell what to keep at each move. A move that goes
 * nowhere tells nobody, an answer for a page that was left is never held, and what was picked on a page is left
 * with it. What it begins with no code to await it is begun in the `work` the composition holds.
 */
export function desk(engine: Engine, shell: Shell, work: Work): Desk {
    const watching = new Set<() => void>();
    let held = started(shell);
    const hold = (next: Held): void => {
        held = next;
        for (const told of watching) {
            told();
        }
    };
    const holding = { begin: work.begin, hold, now: () => held };
    const { below, reading } = readers(engine, holding);
    held = { ...held, beneath: under(held.state, below) };
    held = { ...held, read: reading.turn(held.state.page, held.asked) };
    const unfollow = engine.follow((line) => {
        hold({ ...held, line });
    });
    const unnavigate = engine.navigate((navigation) => {
        hold({ ...held, navigation: drafted(navigation) });
    });
    const act: Act = (step) => {
        const next = step(held.state);
        if (next === held.state) {
            return;
        }
        shell.keep(kept(next));
        hold(moved(held, next, reading, below));
    };
    const asking = (asked: Asked): void => {
        hold({ ...held, asked, read: reading.turn(held.state.page, asked) });
    };
    return {
        act,
        again: () => {
            asking(held.asked);
        },
        answer: answering(engine, act, holding),
        close: () => {
            unfollow();
            unnavigate();
            reading.close();
            below.close();
            watching.clear();
        },
        held: () => held,
        make: making(engine, act, holding),
        pick: (which, id) => {
            asking({ ...held.asked, [which]: id });
        },
        watch: (told) => {
            watching.add(told);
            return () => {
                watching.delete(told);
            };
        },
    };
}
