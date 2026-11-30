import { back, forward, SPACES, switched, toggled } from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';

/** A move of the desktop, asked by a part of the frame: from where it is, where it goes. */
export type Act = (step: (state: Navigated) => Navigated) => void;

/** A key pressed, as the desktop reads it: the key, and whether Command and Control were held. */
export type Key = { readonly command: boolean; readonly control: boolean; readonly key: string };

/**
 * Where a key takes the desktop: ⌘1, ⌘2 and ⌘3 switch the space, ⌘[ and ⌘] go back and forward, ⌃⌘S collapses or
 * expands the bar, and any other key leaves it where it is.
 */
export function keyed(state: Navigated, pressed: Key): Navigated {
    if (!pressed.command) {
        return state;
    }
    if (pressed.control) {
        return pressed.key.toLowerCase() === 's' ? toggled(state) : state;
    }
    const space = SPACES[Number(pressed.key) - 1];
    if (space !== undefined) {
        return switched(state, space);
    }
    if (pressed.key === '[') {
        return back(state);
    }
    return pressed.key === ']' ? forward(state) : state;
}
