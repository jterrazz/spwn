import type { Action, Asked, Navigation, Outcome, PageRead } from '@spwn/core/extension/display';

import type { Confirmed, Engine, EngineLine, Space } from '../../../application/gateway/engine.ts';
import type { Shell } from '../../../application/gateway/shell.ts';
import type { Begin, Work } from '../../../application/gateway/work.ts';
import { beneath, kept, opened, over, restored } from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import { drafted, placeholder } from './drafted.ts';
import { called, given } from './formed.ts';
import type { Act } from './moves.ts';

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
 * What the desktop draws: the line of the engine, its navigation, where the desktop is, the open page as read and
 * what was `asked` of it, the page `beneath` it as read while the open one is drawn over another, the call that is
 * `asking` to be confirmed, the calls still `pending`, and what the last one became.
 */
export type Held = {
    readonly asked: Asked;
    readonly asking: Calling | undefined;
    readonly beneath: PageRead | undefined;
    readonly line: EngineLine;
    readonly navigation: Navigation<Space>;
    readonly pending: readonly string[];
    readonly read: PageRead;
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

// value: the open page as held until the engine answers for it.
const UNREAD: PageRead = { state: 'loading' };

// value: what is said of a declared button before any is pressed.
const SILENT: Told = { says: '', state: 'none' };

type Reader = {
    readonly close: () => void;
    readonly turn: (page: string, asked: Asked) => PageRead;
};

const still = (): void => undefined;

// invariant: one page is read at a time. Turning to a page stops the reading of the one before, and gives what
// invariant: the engine answers at once; every later answer is `heard`, under the name of its page. A page of a
// invariant: space left for later is the window's own, and the engine is not asked for it.
function reader(engine: Engine, heard: (page: string, read: PageRead) => void): Reader {
    let leave = still;
    return {
        close: () => {
            leave();
        },
        turn: (page, asked) => {
            leave();
            leave = still;
            const own = placeholder(page);
            if (own !== undefined) {
                return own;
            }
            let first = UNREAD;
            let turned = false;
            leave = engine.read(page, asked, (read) => {
                if (turned) {
                    heard(page, read);
                } else {
                    first = read;
                }
            });
            turned = true;
            return first;
        },
    };
}

function settled(outcome: Outcome): Told {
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

// invariant: a call is pending from the moment it is made to the engine's answer, and what it became is held once
// invariant: it answers. It carries what the owner confirmed. A call that made something to look at opens its page,
// invariant: which says what was made in place of the window.
async function calling(
    engine: Engine,
    act: Act,
    made: Made,
    { hold, now }: Holding,
): Promise<void> {
    const name = called(made.action);
    hold({ ...now(), asking: undefined, pending: [...now().pending, name], told: SILENT });
    const outcome = await engine.act({
        arguments: given(made.action, made.confirmed),
        call: made.action.call,
        confirmed: made.confirmed,
        ...(made.action.target === undefined ? {} : { target: made.action.target }),
    });
    hold({
        ...now(),
        pending: now().pending.filter((pending) => pending !== name),
        told: settled(outcome),
    });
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
        holding.hold({ ...holding.now(), asking: action, told: SILENT });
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
            holding.hold({ ...holding.now(), asking: undefined });
            return;
        }
        holding.begin(async () => {
            await calling(engine, act, { action, confirmed }, holding);
        });
    };
}

// invariant: a page drawn over another leaves that one drawn behind it, read as any open page is; any other page
// invariant: has none beneath it, and the reading of the one there was stops.
function under(state: Navigated, below: Reader): PageRead | undefined {
    if (over(state.page)) {
        return below.turn(beneath(state), {});
    }
    below.close();
    return undefined;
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
