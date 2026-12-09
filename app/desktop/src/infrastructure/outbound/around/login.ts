import type { Action, Outcome } from '@spwn/core/extension/display';

import type { Call } from '../../../application/gateway/engine.ts';
import { named } from '../../../application/gateway/shell.ts';
import type { Granting, Switched } from '../../../application/gateway/shell.ts';
import { call, opening } from '../demo/cells.ts';

/** The target the switch Open at login names, and the argument that says whether a press turns it on or off. */
export const LOGIN = 'Open at login';
const TURNS = 'login';

/** The switch Open at login: a press that turns the app's login item on, or off. */
export function turning(on: boolean, label: string, weight: Action['weight']): Action {
    return call(label, 'permissions.ask', {
        arguments: { [TURNS]: on ? 'on' : 'off' },
        target: LOGIN,
        weight,
    });
}

/**
 * The switch Settings draws for the app's login item: Turn on where it is not registered, Turn off where it is; none
 * for an item macOS holds for approval, which System Settings grants, nor for one not read or not on this Mac.
 */
export function switchOf(state: Granting): Action | undefined {
    if (state === 'granted') {
        return turning(false, 'Turn off', 'plain');
    }
    return state === 'not-asked' ? turning(true, 'Turn on', 'plain') : undefined;
}

/** The Guide's step Open at login: Turn on first, on by default, while it is off, then Skip; else Next. */
export function proposedFirst(state: Granting | undefined, next: string, skip: Action): Action[] {
    return state === 'not-asked'
        ? [turning(true, 'Turn on', 'primary'), skip]
        : [opening('Next', next, 'primary'), skip];
}

/** What the end of the Guide proposes again: Open at login while the item is not registered, and nothing once it is. */
export function proposedAtEnd(state: Granting | undefined): Action[] {
    return state === 'not-asked' ? [turning(true, 'Turn on Open at login', 'plain')] : [];
}

// value: what a press says, by the state macOS then holds of the app's login item; a build with none has nothing to
// value: switch.
const SAID: Readonly<Record<Exclude<Granting, 'unavailable'>, string>> = {
    denied: 'macOS holds it for your approval: System Settings → General → Login Items.',
    granted: 'Spwn opens when you log in, in the menu bar.',
    'not-asked': 'Spwn no longer opens when you log in.',
    unread: 'Switched: what macOS now holds is read again.',
};
const UNSWITCHED = 'This build of Spwn has no login item to switch.';

// invariant: a press switches the app's login item through the shell, once, on or off as its argument says, then
// invariant: every open page that says the permissions reads them again; a refusal keeps macOS's words, and a shell
// invariant: with no login item refuses it.
export async function switching(
    pressed: Call,
    login: ((on: boolean) => Promise<Switched>) | undefined,
    again: () => void,
): Promise<Outcome> {
    if (login === undefined) {
        return { state: 'refused', why: UNSWITCHED };
    }
    const switched = await login(pressed.arguments[TURNS] !== 'off');
    again();
    if (switched.state === 'refused') {
        return switched;
    }
    return switched.login === 'unavailable'
        ? { state: 'refused', why: UNSWITCHED }
        : { says: SAID[switched.login], state: 'done' };
}

/** What a press the window answers itself says, in the name of the app it is drawn in. */
export function namedOutcome(outcome: Outcome, app: string): Outcome {
    return outcome.state === 'done'
        ? { ...outcome, says: named(outcome.says, app) }
        : { ...outcome, why: named(outcome.why, app) };
}
