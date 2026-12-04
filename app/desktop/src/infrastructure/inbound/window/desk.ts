import type { Action, Asked, Navigation, PageRead } from '@spwn/core/extension/display';

import type {
    Acted,
    Choices,
    Chooses,
    Confirmed,
    Engine,
    EngineLine,
    Space,
} from '../../../application/gateway/engine.ts';
import type { Shell } from '../../../application/gateway/shell.ts';
import type { Work } from '../../../application/gateway/work.ts';
import {
    beneath,
    first,
    kept,
    opened,
    over,
    restored,
} from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import { drafted } from './drafted.ts';
import { called, given } from './formed.ts';
import type { Act } from './moves.ts';
import { commanding, dismissing, reaching, SILENT, telling } from './reached.ts';
import type { Calling, Commanding, Holding as Holds, Later, Told } from './reached.ts';
import { reader, under, UNREAD } from './reader.ts';
import type { Reader } from './reader.ts';
import { retypedOf } from './retyped.ts';
import type { Retyped } from './retyped.ts';

export type { Calling, Told } from './reached.ts';

/**
 * What the desktop draws: the line of the engine, its navigation, where the desktop is, the open page as read and
 * what was `asked` of it, the page `beneath` it as read while the open one is drawn over another, the call that is
 * `asking` to be confirmed, what its sheet was answered and `retyped` when it is asked again, the calls still
 * `pending`, what the last one became, and the `command` a machine is asked in its sheet.
 */
export type Held = {
    readonly asked: Asked;
    readonly asking: Calling | undefined;
    readonly beneath: PageRead | undefined;
    readonly command: Commanding | undefined;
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
    readonly choices: Choices | undefined;
    readonly close: () => void;
    readonly dismiss: () => void;
    readonly held: () => Held;
    readonly make: (action: Action) => void;
    readonly pick: (which: keyof Asked, id: string) => void;
    readonly run: (typed: string | undefined) => void;
    readonly watch: (told: () => void) => () => void;
};

/** The line held until the engine says its first: nothing was heard yet. */
export const WAITING: EngineLine = { state: 'connecting' };

type Holding = Holds<Held>;

function settled(outcome: Acted): Told {
    return outcome.state === 'done'
        ? { says: outcome.says, state: 'done' }
        : { says: outcome.why, state: 'refused' };
}

type Made = { readonly action: Calling; readonly confirmed: Confirmed };

// value: the calls whose thing is gone once done, so the page that showed it has nothing left to open: a machine
// value: deleted takes the window back to the Overview of Machine (plan amendment 140 (a), QA-REAL part 3's R12).
const LEAVES: ReadonlySet<string> = new Set(['machines.delete']);

// invariant: a call is pending from the moment it is made to the engine's answer, and what it became is held once
// invariant: it answers. It carries what the owner confirmed. A call that made something to look at opens its page,
// invariant: which says what was made in place of the window. A call whose sheet typed what it is made with, refused
// invariant: while the desktop stayed on its page and no other sheet asks, is asked again in its sheet, what was
// invariant: typed kept and the refusal drawn there, so nothing is typed twice (plan amendment 135, N6).
async function calling(engine: Engine, act: Act, made: Made, holding: Holding): Promise<void> {
    const { hold, now } = holding;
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
    const retyped = retypedOf(made.action, made.confirmed, outcome);
    if (retyped !== undefined && now().asking === undefined && now().state.page === page) {
        hold({ ...now(), asking: made.action, pending, retyped, told: SILENT });
        return;
    }
    hold({ ...now(), pending });
    telling(holding, settled(outcome));
    const to =
        outcome.state === 'done'
            ? (outcome.opens ?? (LEAVES.has(made.action.call) ? first('machine') : undefined))
            : undefined;
    if (to !== undefined) {
        act((state) => opened(state, to));
    }
}

// invariant: a button that opens a page moves the desktop there and calls nothing. A terminal on a machine is opened
// invariant: through the shell at once, and a command on one is asked in its own sheet. Any other call that asks
// invariant: nothing is made at once; one that asks is held as the question of a sheet, and is not made until the
// invariant: owner answers it.
function making(engine: Engine, act: Act, holding: Holding, shell: Shell): Desk['make'] {
    return (action) => {
        if (action.kind === 'open') {
            act((state) => opened(state, action.page));
            return;
        }
        if (reaching(action, holding, shell)) {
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
        command: undefined,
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

// value: the wait of the window itself, the timer of its page.
function waited(ms: number, then: () => void): void {
    globalThis.setTimeout(then, ms);
}

function started(shell: Shell): Held {
    return {
        asked: {},
        asking: undefined,
        beneath: undefined,
        command: undefined,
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
 * with it. What it begins with no code to await it is begun in the `work` the composition holds, and what it says of a
 * call done leaves `later`.
 */
export function desk(
    engine: Chooses & Engine,
    shell: Shell,
    work: Work,
    later: Later = waited,
): Desk {
    const watching = new Set<() => void>();
    let held = started(shell);
    const hold = (next: Held): void => {
        held = next;
        for (const told of watching) {
            told();
        }
    };
    const holding = { begin: work.begin, hold, later, now: () => held };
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
        choices: engine.choices,
        close: () => {
            unfollow();
            unnavigate();
            reading.close();
            below.close();
            watching.clear();
        },
        dismiss: dismissing(holding),
        held: () => held,
        make: making(engine, act, holding, shell),
        pick: (which, id) => {
            asking({ ...held.asked, [which]: id });
        },
        run: commanding(shell.exec, holding),
        watch: (told) => {
            watching.add(told);
            return () => {
                watching.delete(told);
            };
        },
    };
}
