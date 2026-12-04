import type { Action, Asked, Navigation, PageRead } from '@spwn/core/extension/display';

import type {
    Acted,
    Confirmed,
    Engine,
    EngineLine,
    Space,
} from '../../../application/gateway/engine.ts';
import type { Ran, Shell } from '../../../application/gateway/shell.ts';
import type { Begin, Work } from '../../../application/gateway/work.ts';
import { beneath, kept, opened, over, restored } from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import { commanded } from './commanded.ts';
import { drafted } from './drafted.ts';
import { called, given } from './formed.ts';
import type { Act } from './moves.ts';
import { reader, under, UNREAD } from './reader.ts';
import type { Reader } from './reader.ts';
import { retypedOf } from './retyped.ts';
import type { Retyped } from './retyped.ts';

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
 * One command asked on a machine in its own sheet: the `machine`, what was `typed` last, whether it is `running`, and
 * what the last one run became, `ran`, or why it was refused before it ran.
 */
export type Commanding = {
    readonly machine: string;
    readonly ran: Ran | undefined;
    readonly running: boolean;
    readonly typed: string;
};

/** What waits `ms` milliseconds, then does `then`. */
export type Later = (ms: number, then: () => void) => void;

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

// value: what is said of a declared button before any is pressed.
const SILENT: Told = { says: '', state: 'none' };

// value: how long what a call became is said once it is done, before it leaves; a refusal stays until the next act or
// value: until it is dismissed (QA-REAL part 3, R13).
export const DONE_FOR = 6000;

// value: the calls of a machine the window makes through the process's own command line, never through the engine:
// value: a terminal on it and one command there (plan amendment 140 (c)).
export const TERMINAL = 'machines.ssh';
export const EXEC = 'machines.exec';

function settled(outcome: Acted): Told {
    return outcome.state === 'done'
        ? { says: outcome.says, state: 'done' }
        : { says: outcome.why, state: 'refused' };
}

type Holding = {
    readonly begin: Begin;
    readonly hold: (next: Held) => void;
    readonly later: Later;
    readonly now: () => Held;
};

// invariant: what a call became is held; once done, it leaves after `DONE_FOR`, unless something else was said since.
function telling({ hold, later, now }: Holding, told: Told): void {
    hold({ ...now(), told });
    if (told.state === 'done') {
        later(DONE_FOR, () => {
            if (now().told === told) {
                hold({ ...now(), told: SILENT });
            }
        });
    }
}

// invariant: a machine is reached through the shell only on an engine, never in the demo, and only by a call made on
// invariant: a machine the shell can reach; any other call is the engine's.
function reachOf(
    action: Calling,
    line: EngineLine,
    shell: Shell,
): 'command' | 'terminal' | undefined {
    if (action.target === undefined || line.state === 'demo') {
        return undefined;
    }
    if (action.call === TERMINAL && shell.terminal !== undefined) {
        return 'terminal';
    }
    return action.call === EXEC && shell.exec !== undefined ? 'command' : undefined;
}

// invariant: a terminal is pending from its press to the process's answer, then said in the window's words.
async function opening(
    terminal: NonNullable<Shell['terminal']>,
    action: Calling,
    holding: Holding,
): Promise<void> {
    const name = called(action);
    const machine = action.target ?? '';
    holding.hold({ ...holding.now(), pending: [...holding.now().pending, name], told: SILENT });
    const reached = await terminal(machine);
    const pending = holding.now().pending.filter((each) => each !== name);
    holding.hold({ ...holding.now(), pending });
    telling(
        holding,
        reached.state === 'done'
            ? { says: `A terminal opens on ${machine}.`, state: 'done' }
            : { says: `No terminal opened on ${machine}: ${reached.why}`, state: 'refused' },
    );
}

// invariant: a command is run only as the words it is cut into, one at a time per sheet; a command that cannot be cut
// invariant: is refused in the sheet before anything runs; leaving the sheet runs nothing, and what is running is let
// invariant: run to its end, unseen.
function commanding(exec: Shell['exec'], holding: Holding): Desk['run'] {
    return (typed) => {
        const command = holding.now().command;
        if (command === undefined || command.running) {
            if (typed === undefined) {
                holding.hold({ ...holding.now(), command: undefined });
            }
            return;
        }
        if (typed === undefined || exec === undefined) {
            holding.hold({ ...holding.now(), command: undefined });
            return;
        }
        const cut = commanded(typed);
        if (cut.state === 'refused') {
            holding.hold({ ...holding.now(), command: { ...command, ran: cut, typed } });
            return;
        }
        holding.hold({ ...holding.now(), command: { ...command, running: true, typed } });
        holding.begin(async () => {
            const ran = await exec(command.machine, cut.words);
            const now = holding.now().command;
            if (now?.machine === command.machine && now.running) {
                holding.hold({ ...holding.now(), command: { ...now, ran, running: false } });
            }
        });
    };
}

type Made = { readonly action: Calling; readonly confirmed: Confirmed };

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
    const to = outcome.state === 'done' ? outcome.opens : undefined;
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
        const reach = reachOf(action, holding.now().line, shell);
        const { terminal } = shell;
        if (reach === 'terminal' && terminal !== undefined) {
            holding.begin(async () => {
                await opening(terminal, action, holding);
            });
            return;
        }
        if (reach === 'command') {
            holding.hold({
                ...holding.now(),
                command: { machine: action.target ?? '', ran: undefined, running: false, typed: '' },
                told: SILENT,
            });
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
export function desk(engine: Engine, shell: Shell, work: Work, later: Later = waited): Desk {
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
        close: () => {
            unfollow();
            unnavigate();
            reading.close();
            below.close();
            watching.clear();
        },
        dismiss: () => {
            if (held.told.state !== 'none') {
                hold({ ...held, told: SILENT });
            }
        },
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
