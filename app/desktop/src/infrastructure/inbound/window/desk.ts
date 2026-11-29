import type { Asked, Engine, EngineLine, Navigation } from '../../../application/gateway/engine.ts';
import type { Shell } from '../../../application/gateway/shell.ts';
import { kept, opened, restored } from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import type { Action, Outcome, PageRead } from '../../../application/page/document.ts';
import { called } from './formed.ts';
import type { Act } from './moves.ts';

/**
 * What the window says of the last declared button pressed: nothing yet; that it `asks` to be confirmed; or what
 * its call became, `done` or `refused`, in the engine's sentence.
 */
export type Told = {
    readonly says: string;
    readonly state: 'asks' | 'done' | 'none' | 'refused';
};

/**
 * What the desktop draws: the line of the engine, its navigation, where the desktop is, the open page as read and
 * what was `asked` of it, the calls still `pending`, and what the last one became.
 */
export type Held = {
    readonly asked: Asked;
    readonly line: EngineLine;
    readonly navigation: Navigation;
    readonly pending: readonly string[];
    readonly read: PageRead;
    readonly state: Navigated;
    readonly told: Told;
};

/**
 * The desk the frame is drawn from: what it holds now, a move, a declared button pressed, a span or a scope picked,
 * the open page read `again`, who is told when it changes, and its end.
 */
export type Desk = {
    readonly act: Act;
    readonly again: () => void;
    readonly close: () => void;
    readonly held: () => Held;
    readonly make: (action: Action) => void;
    readonly pick: (which: 'scope' | 'span', id: string) => void;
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
// invariant: the engine answers at once; every later answer is `heard`, under the name of its page.
function reader(engine: Engine, heard: (page: string, read: PageRead) => void): Reader {
    let leave = still;
    return {
        close: () => {
            leave();
        },
        turn: (page, asked) => {
            leave();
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

type Holding = { readonly hold: (next: Held) => void; readonly now: () => Held };

// invariant: a call is pending from its press to the engine's answer, and what it became is held once it answers.
// invariant: A call that asks to be confirmed is not made: the sheet that confirms is not built, and the window
// invariant: says so rather than make it unconfirmed.
async function calling(
    engine: Engine,
    action: Extract<Action, { readonly kind: 'call' }>,
    { hold, now }: Holding,
): Promise<void> {
    if (action.confirms) {
        hold({
            ...now(),
            told: {
                says: `${action.label} asks to be confirmed, and the sheet that confirms is not built yet.`,
                state: 'asks',
            },
        });
        return;
    }
    const name = called(action);
    hold({ ...now(), pending: [...now().pending, name], told: SILENT });
    const outcome = await engine.act({
        arguments: action.arguments ?? {},
        call: action.call,
        target: action.target,
    });
    hold({
        ...now(),
        pending: now().pending.filter((pending) => pending !== name),
        told: settled(outcome),
    });
}

// invariant: a button that opens a page moves the desktop there and calls nothing; any other makes its call.
function making(engine: Engine, act: Act, holding: Holding): Desk['make'] {
    return (action) => {
        if (action.kind === 'open') {
            act((state) => opened(state, action.page));
            return;
        }
        void calling(engine, action, holding);
    };
}

// invariant: a move inside the open page keeps what was read and picked; a move to another reads it, asked nothing.
function moved(held: Held, next: Navigated, reading: Reader): Held {
    return next.page === held.state.page
        ? { ...held, state: next }
        : { ...held, asked: {}, read: reading.turn(next.page, {}), state: next, told: SILENT };
}

function started(shell: Shell): Held {
    return {
        asked: {},
        line: WAITING,
        navigation: { agent: [], machine: [], os: [] },
        pending: [],
        read: UNREAD,
        state: restored(shell.kept()),
        told: SILENT,
    };
}

/**
 * The desk of one engine and one shell: it starts where the shell kept the desktop, follows the line and the
 * navigation of the engine, reads the open page and no other, under the span and the scope picked on it, and hands
 * the shell what to keep at each move. A move that goes nowhere tells nobody, an answer for a page that was left is
 * never held, and what was picked on a page is left with it.
 */
export function desk(engine: Engine, shell: Shell): Desk {
    const watching = new Set<() => void>();
    let held = started(shell);
    const hold = (next: Held): void => {
        held = next;
        for (const told of watching) {
            told();
        }
    };
    const reading = reader(engine, (page, read) => {
        if (held.state.page === page) {
            hold({ ...held, read });
        }
    });
    held = { ...held, read: reading.turn(held.state.page, held.asked) };
    const unfollow = engine.follow((line) => {
        hold({ ...held, line });
    });
    const unnavigate = engine.navigate((navigation) => {
        hold({ ...held, navigation });
    });
    const act: Act = (step) => {
        const next = step(held.state);
        if (next === held.state) {
            return;
        }
        shell.keep(kept(next));
        hold(moved(held, next, reading));
    };
    const asking = (asked: Asked): void => {
        hold({ ...held, asked, read: reading.turn(held.state.page, asked) });
    };
    return {
        act,
        again: () => {
            asking(held.asked);
        },
        close: () => {
            unfollow();
            unnavigate();
            reading.close();
            watching.clear();
        },
        held: () => held,
        make: making(engine, act, { hold, now: () => held }),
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
