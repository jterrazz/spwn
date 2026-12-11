import type { Action, Cell, Tone } from '@spwn/core/extension/display';

import type { Hypervisor } from '../../../application/gateway/engine.ts';
import type {
    Granting,
    Mac,
    Permission,
    Permissions,
    Reached,
} from '../../../application/gateway/shell.ts';
import { call, opening, pressed, quiet } from '../demo/cells.ts';
import { switchOf } from './login.ts';

/** What a step of the Guide says it is in: a tone, and the words of its badge. */
export type State = readonly [tone: Tone, text: string];

/**
 * A step of the Guide: its name, what it says and the detail of it, the tone it is left in once behind, its state,
 * and what is needed of it.
 */
export type Walk = readonly [
    id: string,
    label: string,
    says: string,
    detail: string,
    left: Tone | undefined,
    state: State,
    needed: string,
];

/**
 * What the Guide is drawn from: the `mac` the shell read, none when it read nothing; the permissions: the
 * reference's, as the demo draws them, not read, as while the shell has not answered, or as the shell read them; and
 * the `machines` of a home whose tree carries the engine's remedy `setup.own`, that remedy while it does, `made` once
 * a tree is read without it, none in a home whose tree never carried it; and the `app` the window is drawn in, which
 * the Guide names, none where no process names it.
 */
export type Guided = {
    readonly app?: string;
    readonly hypervisor?: 'unread' | Hypervisor;
    readonly mac: Mac | undefined;
    readonly machines?: 'made' | { readonly remedy: Action };
    readonly named?: string;
    readonly permissions: 'reference' | 'unread' | Permissions;
};

export const UNREAD: State = ['plain', 'Not read'];

// value: what a step that asks macOS says while the window does not read the permissions, its Ask drawn closed.
export const WAITS = 'Asking waits until this window reads the permissions';

// value: what the step that checks Local Network says while its Check is drawn closed.
export const CHECK_WAITS = 'Checking waits until this window reads the permissions';

// value: the target the buttons of Local Network name, and the argument that makes one open its pane of System
// value: Settings rather than try.
export const NETWORK = 'Local Network';
export const PANE = 'pane';

// value: what the window says where macOS dropped the try of Local Network (plan amendment 137).
export const NOT_ALLOWED = 'Not allowed: open System Settings → Privacy & Security → Local Network';

// value: what the window says where no machine runs to try, so no connection was made (plan amendments 141 and 195
// value: (a)): it names no moment macOS asks, which no proof has shown.
export const NO_MACHINE = 'Not checked: no machine runs on this Mac to try a connection to.';

// value: the steps whose state is a permission macOS gives a read of, by that permission.
const ASKED: ReadonlyMap<string, Permission> = new Map([
    ['login', 'login'],
    ['notifications', 'notifications'],
]);

// value: the one step whose state the app learns by trying, Local Network.
const TRIES = 'local-network';

// value: what a step says of its permission, by the state macOS said of it: its state, and the tone it is left in.
const GRANTED: Readonly<
    Record<Exclude<Granting, 'unread'>, readonly [state: State, left: Tone | undefined]>
> = {
    denied: [['bad', 'Denied'], 'warn'],
    granted: [['ok', 'Granted'], 'ok'],
    'not-asked': [['plain', 'Not asked'], undefined],
    unavailable: [['plain', 'Not on this Mac'], undefined],
};

// value: what a step adds to its detail when its permission is turned off.
const DENIED = 'Turned off: grant it in System Settings, under Privacy & Security.';

const UNTRIED: State = ['plain', 'Not tried'];

// value: what Local Network is said in, by what the last try found: its state, the tone it is left in, and what its
// value: detail adds.
const TRIED: Readonly<
    Record<Reached, readonly [state: State, left: Tone | undefined, after: string]>
> = {
    allowed: [
        ['ok', 'Allowed'],
        'ok',
        'Spwn reached a machine that runs on this Mac: macOS lets it.',
    ],
    dropped: [
        ['bad', 'Not allowed'],
        'warn',
        `${NOT_ALLOWED}. If macOS just asked you, Try again once you answered.`,
    ],
    'no-machine': [['plain', 'Not tried yet'], undefined, NO_MACHINE],
    unread: [
        UNREAD,
        undefined,
        'The check answered nothing Spwn can read: Check again tries once more.',
    ],
    untried: [
        UNTRIED,
        undefined,
        'macOS gives Spwn no read of it. Check tries one connection and says what macOS let through.',
    ],
};

/** What Local Network is said in, by what the last try found. */
export function triedAs(found: Reached): State {
    return TRIED[found][0];
}

/** The state macOS said of the permission a step asks for, none for a step that asks for none or the reference. */
export function granting(id: string, given: Guided): Granting | undefined {
    const permission = ASKED.get(id);
    if (permission === undefined || given.permissions === 'reference') {
        return undefined;
    }
    return given.permissions === 'unread' ? 'unread' : given.permissions[permission];
}

/** What the last try of Local Network found, none for any other step, the reference, or permissions not read. */
export function reaching(id: string, given: Guided): Reached | undefined {
    if (id !== TRIES || given.permissions === 'reference' || given.permissions === 'unread') {
        return undefined;
    }
    return given.permissions['local-network'];
}

// invariant: Local Network is said as the last try found it and never otherwise: allowed is drawn done, dropped says
// invariant: where it is granted, and no try, no machine running or an answer unread claim nothing.
function tried(walk: Walk, found: Reached): Walk {
    const [id, label, says, detail] = walk;
    const [state, left, after] = TRIED[found];
    return [id, label, says, `${detail} ${after}`, left, state, walk[6]];
}

/** A step of a permission read granted, denied or not asked, as macOS said it, or tried; none for any other step. */
export function granted(walk: Walk, given: Guided): undefined | Walk {
    const [id, label, says, detail] = walk;
    const found = reaching(id, given);
    if (found !== undefined) {
        return tried(walk, found);
    }
    const state = granting(id, given);
    if (state === undefined || state === 'unread') {
        return undefined;
    }
    const [read, left] = GRANTED[state];
    return [
        id,
        label,
        says,
        state === 'denied' ? `${detail} ${DENIED}` : detail,
        left,
        read,
        walk[6],
    ];
}

/**
 * The button of a permission's row in Settings: the switch Open at login (`login.ts`), and Allow for Notifications
 * never asked, which this window asks itself; none for any other.
 */
export function pressedFor(permission: Permission, state: Granting): Cell {
    const turned = permission === 'login' ? switchOf(state) : undefined;
    if (turned !== undefined) {
        return pressed(turned);
    }
    return permission === 'notifications' && state === 'not-asked'
        ? pressed(call('Allow', 'permissions.ask', { target: 'Notifications' }))
        : quiet('');
}

/** The button that tries Local Network, or tries it again. */
export function trying(label: string, weight: Action['weight']): Action {
    return call(label, 'permissions.ask', { target: NETWORK, weight });
}

/** The button that opens System Settings on the pane of Local Network. */
export function paning(weight: Action['weight']): Action {
    return call('Open System Settings', 'permissions.ask', {
        arguments: { [PANE]: 'local-network' },
        target: NETWORK,
        weight,
    });
}

/** The button that checks Local Network by one connection: Check before any, Check again after one. */
export function checking(found: Reached, weight: Action['weight']): Action {
    return trying(found === 'untried' ? 'Check' : 'Check again', weight);
}

// invariant: Local Network never offers an Ask: no act of the window was proved to make macOS ask, so before any press
// invariant: the step offers Next and a Check of one connection, which says what macOS let through and claims no
// invariant: prompt (plan amendment 195 (a)). Next once a check went through; the pane, then Try again, where macOS
// invariant: dropped it; Check again where it read nothing.
export function tryingAll(found: Reached, next: string): readonly Action[] {
    if (found === 'allowed') {
        return [opening('Next', next, 'primary')];
    }
    if (found === 'dropped') {
        return [paning('primary'), trying('Try again', 'plain')];
    }
    if (found === 'unread') {
        return [checking(found, 'primary')];
    }
    return [opening('Next', next, 'primary'), checking(found, 'plain')];
}

/**
 * The Ask of a step: none for a permission read granted, denied or not on this Mac, since macOS shows no prompt for
 * them; open for one not asked, which this window asks, Notifications; closed while nothing was read.
 */
export function asking(id: string, label: string, given: Guided): Action | undefined {
    const state = granting(id, given) ?? (given.permissions === 'unread' ? 'unread' : undefined);
    if (state === 'granted' || state === 'denied' || state === 'unavailable') {
        return undefined;
    }
    return call('Ask', 'permissions.ask', {
        target: label,
        weight: 'primary',
        ...(state === 'unread' ? { waits: WAITS } : {}),
    });
}

/**
 * Ready over the permissions read: the reference's walk while Local Network was dropped, not tried or not read while
 * no try said it, All granted once every step's permission is and Local Network allowed, and Ready once it is.
 */
export function summed(walk: Walk, permissions: Permissions): Walk {
    const [id, label, , detail] = walk;
    const needed = walk[6];
    const found = permissions['local-network'];
    if (found === 'dropped') {
        return walk;
    }
    if (found !== 'allowed') {
        return [
            id,
            label,
            'Spwn runs. Local Network is not known yet: its step tries it.',
            detail,
            undefined,
            triedAs(found),
            needed,
        ];
    }
    const all = [...ASKED.values()].every((permission) => permissions[permission] === 'granted');
    return [
        id,
        label,
        all
            ? 'Spwn runs. Every permission is granted.'
            : 'Spwn runs. Every permission it needs is granted.',
        'Each permission stays in Settings, under Permissions.',
        'ok',
        ['ok', all ? 'All granted' : 'Ready'],
        needed,
    ];
}
