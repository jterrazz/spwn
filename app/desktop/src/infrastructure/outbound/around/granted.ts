import type { Action, Tone } from '@spwn/core/extension/display';

import type { Hypervisor } from '../../../application/gateway/engine.ts';
import type { Granting, Mac, Permission, Permissions } from '../../../application/gateway/shell.ts';
import { call } from '../demo/cells.ts';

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
 * What the Guide is drawn from: the `mac` the shell read, none when it read nothing; and the permissions: the
 * reference's, as the demo draws them, not read, as while the shell has not answered, or as the shell read them.
 */
export type Guided = {
    readonly hypervisor?: 'unread' | Hypervisor;
    readonly mac: Mac | undefined;
    readonly permissions: 'reference' | 'unread' | Permissions;
};

export const UNREAD: State = ['plain', 'Not read'];

// value: what a step that asks macOS says while the window does not read the permissions, its Ask drawn closed.
export const WAITS = 'Asking waits until this window reads the permissions';

// value: the steps whose state is a permission of macOS, which only a read of the permissions says, by that permission.
const ASKED: ReadonlyMap<string, Permission> = new Map([
    ['login', 'login'],
    ['notifications', 'notifications'],
    ['local-network', 'local-network'],
]);

// value: the one permission Spwn needs, which Ready says missing while it is not granted.
const REQUIRED: Permission = 'local-network';

// value: what asks Local Network: macOS itself, the first time Spwn reaches a machine; no read of it asks anything.
const ASKS_ITSELF = 'macOS asks it the first time Spwn reaches a machine';

// value: what a step says of its permission, by the state macOS said of it: its state, and the tone it is left in.
const GRANTED: Readonly<
    Record<Exclude<Granting, 'unread'>, readonly [state: State, left: Tone | undefined]>
> = {
    denied: [['bad', 'Denied'], 'warn'],
    granted: [['ok', 'Granted'], 'ok'],
    'not-asked': [['plain', 'Not asked'], undefined],
};

// value: what a step adds to its detail when its permission is turned off.
const DENIED = 'Turned off: grant it in System Settings, under Privacy & Security.';

/** The state macOS said of the permission a step asks for, none for a step that asks for none or the reference. */
export function granting(id: string, given: Guided): Granting | undefined {
    const permission = ASKED.get(id);
    if (permission === undefined || given.permissions === 'reference') {
        return undefined;
    }
    return given.permissions === 'unread' ? 'unread' : given.permissions[permission];
}

/** A step of a permission read granted, denied or not asked, as macOS said it; none for any other step. */
export function granted(walk: Walk, given: Guided): undefined | Walk {
    const [id, label, says, detail] = walk;
    const state = granting(id, given);
    if (state === undefined || state === 'unread') {
        return undefined;
    }
    const [read, left] = GRANTED[state];
    const after =
        state === 'denied'
            ? DENIED
            : state === 'not-asked' && id === 'local-network'
              ? `${ASKS_ITSELF}.`
              : undefined;
    return [
        id,
        label,
        says,
        after === undefined ? detail : `${detail} ${after}`,
        left,
        read,
        walk[6],
    ];
}

/**
 * The Ask of a step: none for a permission read granted or denied, since macOS shows no prompt for either; open for
 * one not asked where this window asks it, Notifications, else saying what asks it; closed while nothing was read.
 */
export function asking(id: string, label: string, given: Guided): Action | undefined {
    const state = granting(id, given);
    if (state === 'granted' || state === 'denied') {
        return undefined;
    }
    const waits =
        state === 'unread'
            ? WAITS
            : state === 'not-asked' && id === 'local-network'
              ? ASKS_ITSELF
              : undefined;
    return call('Ask', 'permissions.ask', {
        target: label,
        weight: 'primary',
        ...(waits === undefined ? {} : { waits }),
    });
}

/**
 * Ready over the permissions read: the reference's walk while the one Spwn needs is missing, not read while it is,
 * All granted once every step's permission is, and Ready once the one needed is.
 */
export function summed(walk: Walk, permissions: Permissions): Walk {
    const [id, label, , detail] = walk;
    const needed = walk[6];
    const required = permissions[REQUIRED];
    if (required === 'denied' || required === 'not-asked') {
        return walk;
    }
    if (required === 'unread') {
        return [
            id,
            label,
            `Spwn runs. Local Network is not read here: ${ASKS_ITSELF}.`,
            detail,
            undefined,
            UNREAD,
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
