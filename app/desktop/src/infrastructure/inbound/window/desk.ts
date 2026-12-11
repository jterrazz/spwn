import type { Action, Asked } from '@spwn/core/extension/display';

import type {
    Choices,
    Chooses,
    Confirmed,
    Engine,
    EngineLine,
} from '../../../application/gateway/engine.ts';
import type { Shell } from '../../../application/gateway/shell.ts';
import type { Work } from '../../../application/gateway/work.ts';
import { beneath, kept, opened, over, restored } from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import { NO_OPERATIONS } from '../../../application/operations/state.ts';
import { calling, feeding, UNASKED } from './calling.ts';
import type { Held } from './calling.ts';
import { drafted } from './drafted.ts';
import { freshening } from './freshened.ts';
import type { Freshen } from './freshened.ts';
import type { Act } from './moves.ts';
import { plannedAnswer, planner } from './planned.ts';
import { commanding, dismissing, reaching, SILENT, waited, watcher } from './reached.ts';
import type { Holding as Holds, Later } from './reached.ts';
import { reader, under, UNREAD } from './reader.ts';
import type { Reader } from './reader.ts';

export type { Held } from './calling.ts';
export type { Calling, Told } from './reached.ts';

/**
 * The desk the frame is drawn from: what it holds now, a move, a declared button pressed, the `answer` of the sheet
 * a call asked, which is what was confirmed or nothing when the sheet was left, the `plan` of the name typed in a
 * sheet whose call shows its plan first, one thing picked of what a page is asked, the open page read `again`, who
 * is told when it changes, and its end.
 */
export type Desk = {
    readonly act: Act;
    readonly again: () => void;
    readonly answer: (confirmed: Confirmed | undefined) => void;
    readonly choices: Choices | undefined;
    readonly close: () => void;
    readonly dismiss: () => void;
    readonly forget: (id: string) => void;
    readonly freshen: Freshen | undefined;
    readonly held: () => Held;
    readonly make: (action: Action) => void;
    readonly pick: (which: keyof Asked, id: string) => void;
    readonly plan: (name: string) => void;
    readonly run: (typed: string | undefined) => void;
    readonly watch: (told: () => void) => () => void;
};

/** The line held until the engine says its first: nothing was heard yet. */
export const WAITING: EngineLine = { state: 'connecting' };

type Holding = Holds<Held> & { readonly app: string };

type Choosing = Chooses & Engine;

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
        holding.hold({ ...holding.now(), ...UNASKED, asking: action, told: SILENT });
    };
}

// invariant: the answer of a sheet makes the call it asked about, with what was confirmed; leaving the sheet makes
// invariant: nothing. An answer with no question held does nothing, and so does the answer of a call whose plan is
// invariant: shown first while that plan was not shown: the yes is never given to a plan the owner did not see.
function answering(engine: Engine, act: Act, holding: Holding): Desk['answer'] {
    return (confirmed) => {
        const action = holding.now().asking;
        if (action !== undefined && confirmed === undefined) {
            holding.hold({ ...holding.now(), ...UNASKED, asking: undefined });
        }
        const answered =
            action === undefined || confirmed === undefined
                ? undefined
                : plannedAnswer(action, holding.now().planning, confirmed);
        if (action !== undefined && answered !== undefined) {
            holding.begin(async () => {
                await calling(engine, act, { action, confirmed: answered }, holding);
            });
        }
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
        ...UNASKED,
        command: undefined,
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
        command: undefined,
        line: WAITING,
        navigation: drafted({ agent: [], machine: [], os: [] }),
        operations: NO_OPERATIONS,
        ...UNASKED,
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
 * with it. What it begins with no code to await it is begun in the `work` the composition holds, and what it says of a
 * call done leaves `later`.
 */
export function desk(engine: Choosing, shell: Shell, work: Work, later: Later = waited): Desk {
    const watching = new Set<() => void>();
    let held = started(shell);
    const hold = (next: Held): void => {
        held = next;
        for (const told of watching) {
            told();
        }
    };
    const holding = { app: shell.app, begin: work.begin, hold, later, now: () => held };
    const { below, reading } = readers(engine, holding);
    held = { ...held, beneath: under(held.state, below) };
    held = { ...held, read: reading.turn(held.state.page, held.asked) };
    const unfollow = engine.follow((line) => {
        hold({ ...held, line });
    });
    const unnavigate = engine.navigate((navigation) => {
        hold({ ...held, navigation: drafted(navigation) });
    });
    const fed = feeding(engine, holding);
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
            fed.close();
            reading.close();
            below.close();
            watching.clear();
        },
        dismiss: dismissing(holding),
        freshen: freshening(shell.fresh, work),
        held: () => held,
        make: making(engine, act, holding, shell),
        pick: (which, id) => {
            asking({ ...held.asked, [which]: id });
        },
        forget: fed.forget,
        plan: planner(engine, holding),
        run: commanding(shell.exec, holding, watcher(watching)),
        watch: watcher(watching),
    };
}
