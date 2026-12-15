import type { Action, Cell, Tone } from '@spwn/core/extension/display';

import type { Hypervisor } from '../../../application/gateway/engine.ts';
import type {
    Granting,
    Mac,
    Permission,
    Permissions,
    Reached,
} from '../../../application/gateway/shell.ts';
import { call, opening, pressed, quiet } from './cells.ts';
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
 * the Guide names.
 */
export type Guided = {
    readonly app: string;
    readonly hypervisor?: 'unread' | Hypervisor;
    readonly mac: Mac | undefined;
    readonly machines?: 'made' | { readonly remedy: Action };
    readonly named?: string;
    readonly permissions: 'reference' | 'unread' | Permissions;
};

export const UNREAD: State = ['plain', 'Not read'];

// value: what a step that asks macOS says while the window does not read the permissions, its Ask drawn closed.
export const WAITS = 'Asking waits until this window reads the permissions';

// value: the target the buttons of Local Network name, and the argument that makes one open its pane of System
// value: Settings rather than try.
export const NETWORK = 'Local Network';
export const PANE = 'pane';

// value: what the window says where macOS held the ask of Local Network (plan amendment 137).
export const NOT_ALLOWED = 'Not allowed: open System Settings → Privacy & Security → Local Network';

// value: what the window says where macOS held the first ask of this launch to its end: its prompt may still be up,
// value: and a refusal given before shows none, so neither is claimed.
export const NOT_YET =
    'Not allowed yet: choose Allow in the prompt of macOS, then Try again. No prompt? Open System Settings → Privacy & Security → Local Network';

// value: the steps whose state is a permission macOS gives a read of, by that permission.
const ASKED: ReadonlyMap<string, Permission> = new Map([
    ['login', 'login'],
    ['notifications', 'notifications'],
]);

// value: the one step whose state the app learns by asking, Local Network.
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

const UNTRIED: State = ['plain', 'Not asked'];

// value: what Local Network is said in, by what the last ask found: its state, the tone it is left in, and what its
// value: detail adds.
const TRIED: Readonly<
    Record<Reached, readonly [state: State, left: Tone | undefined, after: string]>
> = {
    allowed: [['ok', 'Allowed'], 'ok', 'macOS lets Spwn through.'],
    'not-yet': [['warn', 'Not allowed yet'], 'warn', `${NOT_YET}.`],
    'refused-or-unreachable': [
        ['bad', 'Not allowed'],
        'warn',
        `${NOT_ALLOWED}. macOS asks once only. On no network? Join one, then Try again.`,
    ],
    unread: [
        UNREAD,
        undefined,
        'The ask answered nothing Spwn can read: Ask again tries once more.',
    ],
    untried: [
        UNTRIED,
        undefined,
        'macOS gives Spwn no read of it. Ask sends one packet on your local network, which has macOS show its prompt the first time.',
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

// invariant: Local Network is said as the last ask found it and never otherwise: allowed is drawn done, one held says
// invariant: where it is granted, and no ask or an answer unread claim nothing.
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

// value: the button that asks Local Network: Ask before any, Ask again after one nothing could be read of.
function checking(found: Reached, weight: Action['weight']): Action {
    return trying(found === 'untried' ? 'Ask' : 'Ask again', weight);
}

// value: the one button of Local Network's row in Settings: the pane where macOS refused, Try again where the first ask
// value: was held, and its Ask wherever one can tell more.
export function rowing(found: Reached): Action {
    if (found === 'refused-or-unreachable') {
        return paning('primary');
    }
    return found === 'not-yet' ? trying('Try again', 'primary') : checking(found, 'primary');
}

// invariant: Local Network offers an Ask, since the app's first datagram on the local network has macOS show its prompt
// invariant: (setup L2-mac's probe, 13 of 13; DECISIONS 2026-12-14, the Guide rounds 1 and 2). Next once an ask went
// invariant: through; Try again, then the pane, where the first ask was held and its prompt may still be up; the pane,
// invariant: then Try again, where a later one was, since macOS asks once; Ask again where it read nothing.
export function tryingAll(found: Reached, next: string): readonly Action[] {
    if (found === 'allowed') {
        return [opening('Next', next, 'primary')];
    }
    if (found === 'not-yet') {
        return [trying('Try again', 'primary'), paning('plain')];
    }
    if (found === 'refused-or-unreachable') {
        return [paning('primary'), trying('Try again', 'plain')];
    }
    return [checking(found, 'primary')];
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

// value: Ready over the permissions read: the reference's walk while Local Network was refused, what the last ask
// value: found while none said it allowed, All granted once every step's permission is and Local Network allowed, and
// value: Ready once it is.
export function summed(walk: Walk, permissions: Permissions): Walk {
    const [id, label, , detail] = walk;
    const needed = walk[6];
    const found = permissions['local-network'];
    if (found === 'refused-or-unreachable') {
        return walk;
    }
    if (found !== 'allowed') {
        return [
            id,
            label,
            'Spwn runs. Local Network is not known yet: its step asks it.',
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
