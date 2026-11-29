import type { Engine, EngineLine, Navigation } from '../../../application/gateway/engine.ts';
import type { Shell } from '../../../application/gateway/shell.ts';
import { kept, restored } from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import type { PageRead } from '../../../application/page/document.ts';
import type { Act } from './moves.ts';

/** What the desktop draws: the line of the engine, its navigation, where the desktop is, and the open page as read. */
export type Held = {
    readonly line: EngineLine;
    readonly navigation: Navigation;
    readonly read: PageRead;
    readonly state: Navigated;
    readonly told: string;
};

/**
 * The desk the frame is drawn from: what it holds now, a move, a declared button handed back to the engine, whose
 * answer it holds as `told`, who is told when it changes, and its end.
 */
export type Desk = {
    readonly act: Act;
    readonly close: () => void;
    readonly held: () => Held;
    readonly intend: (intent: string) => void;
    readonly watch: (told: () => void) => () => void;
};

/** The line held until the engine says its first: nothing was heard yet. */
export const WAITING: EngineLine = { state: 'connecting' };

// value: the open page as held until the engine answers for it.
const UNREAD: PageRead = { state: 'loading' };

type Reader = {
    readonly close: () => void;
    readonly turn: (page: string) => PageRead;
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
        turn: (page) => {
            leave();
            let first = UNREAD;
            let turned = false;
            leave = engine.read(page, (read) => {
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

/**
 * The desk of one engine and one shell: it starts where the shell kept the desktop, follows the line and the
 * navigation of the engine, reads the open page and no other, and hands the shell what to keep at each move. A move
 * that goes nowhere tells nobody, and an answer for a page that was left is never held.
 */
export function desk(engine: Engine, shell: Shell): Desk {
    const watching = new Set<() => void>();
    let held: Held = {
        line: WAITING,
        navigation: { agent: [], machine: [], os: [] },
        read: UNREAD,
        state: restored(shell.kept()),
        told: '',
    };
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
    held = { ...held, read: reading.turn(held.state.page) };
    const unfollow = engine.follow((line) => {
        hold({ ...held, line });
    });
    const unnavigate = engine.navigate((navigation) => {
        hold({ ...held, navigation });
    });
    return {
        act: (step) => {
            const next = step(held.state);
            if (next === held.state) {
                return;
            }
            shell.keep(kept(next));
            const read = next.page === held.state.page ? held.read : reading.turn(next.page);
            hold({ ...held, read, state: next });
        },
        close: () => {
            unfollow();
            unnavigate();
            reading.close();
            watching.clear();
        },
        held: () => held,
        intend: (intent) => {
            hold({ ...held, told: engine.intend(intent) });
        },
        watch: (told) => {
            watching.add(told);
            return () => {
                watching.delete(told);
            };
        },
    };
}
