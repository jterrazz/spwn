import type { Engine, EngineLine, Navigation } from '../../../application/gateway/engine.ts';
import type { Shell } from '../../../application/gateway/shell.ts';
import { kept, restored } from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import type { Act } from './moves.ts';

/** What the desktop draws: the line of the engine, its navigation, and where the desktop is. */
export type Held = {
    readonly line: EngineLine;
    readonly navigation: Navigation;
    readonly state: Navigated;
};

/** The desk the frame is drawn from: what it holds now, a move, who is told when it changes, and its end. */
export type Desk = {
    readonly act: Act;
    readonly close: () => void;
    readonly held: () => Held;
    readonly watch: (told: () => void) => () => void;
};

/** The line held until the engine says its first: nothing was heard yet. */
export const WAITING: EngineLine = { state: 'connecting' };

/**
 * The desk of one engine and one shell: it starts where the shell kept the desktop, follows the line and the
 * navigation of the engine, and hands the shell what to keep at each move. A move that goes nowhere tells nobody.
 */
export function desk(engine: Engine, shell: Shell): Desk {
    let held: Held = {
        line: WAITING,
        navigation: { agent: [], machine: [], os: [] },
        state: restored(shell.kept()),
    };
    const watching = new Set<() => void>();
    const hold = (next: Held): void => {
        held = next;
        for (const told of watching) {
            told();
        }
    };
    const unfollow = engine.follow((line) => {
        hold({ ...held, line });
    });
    const unnavigate = engine.navigate((navigation) => {
        hold({ ...held, navigation });
    });
    return {
        act: (step) => {
            const state = step(held.state);
            if (state === held.state) {
                return;
            }
            shell.keep(kept(state));
            hold({ ...held, state });
        },
        close: () => {
            unfollow();
            unnavigate();
            watching.clear();
        },
        held: () => held,
        watch: (told) => {
            watching.add(told);
            return () => {
                watching.delete(told);
            };
        },
    };
}
