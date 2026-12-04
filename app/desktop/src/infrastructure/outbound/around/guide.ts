import type { Action, PageDocument, Stage, Tone } from '@spwn/core/extension/display';

import type { Hypervisor } from '../../../application/gateway/engine.ts';
import type {
    Granting,
    Mac,
    Permission,
    Permissions,
} from '../../../application/gateway/shell.ts';
import { AROUND, first } from '../../../application/navigation/state.ts';
import { call, opening } from '../demo/cells.ts';

// value: the room a first machine takes on the disk of this Mac, in bytes, which the Guide asks of it: a macOS image of
// value: Tart unpacks to about 50 GB.
const ROOM = 50_000_000_000;

const GB = 1_000_000_000;

type State = readonly [tone: Tone, text: string];

const UNREAD: State = ['plain', 'Not read'];

// invariant: the step that checks this Mac says what the shell read: a chip that is not Apple silicon first, since no
// invariant: machine runs there, then a disk with less than the room of a first machine, and "Not read" when nothing
// invariant: was read, never a check passed.
function checked(mac: Mac | undefined): State {
    if (mac === undefined) {
        return UNREAD;
    }
    const free = `${String(Math.floor(mac.free / GB))} GB free`;
    if (mac.chip !== 'apple') {
        return ['bad', 'Not Apple silicon'];
    }
    if (mac.free < ROOM) {
        return ['warn', `${free}, ${String(ROOM / GB)} GB needed`];
    }
    return ['ok', `Apple silicon · ${free}`];
}

type Walk = readonly [
    id: string,
    label: string,
    says: string,
    detail: string,
    left: Tone | undefined,
    state: State,
    needed: string,
];

// value: the steps of the Guide of the reference: each its name, what it says and the detail of it, the tone it is
// value: left in once behind, its state as the reference draws it, and what is needed of it.
const WALK: readonly Walk[] = [
    [
        'login',
        'Open at login',
        'Spwn opens when you log in, in the menu bar.',
        'A login item of macOS. Without it you open Spwn yourself after each restart.',
        'ok',
        ['ok', 'Granted'],
        'optional',
    ],
    [
        'notifications',
        'Notifications',
        'Spwn tells you when a long act ends or needs you.',
        'A macOS permission. Its prompt shows only after you press Ask.',
        undefined,
        ['plain', 'Not asked'],
        'optional',
    ],
    [
        'local-network',
        'Local Network',
        'Spwn reaches the VMs it runs on this Mac and your Macs nearby.',
        'A macOS privacy permission. Without it a machine is created and never answers.',
        'warn',
        ['busy', 'Checking'],
        'needed to reach your machines',
    ],
    [
        'this-mac',
        'This Mac',
        'Spwn runs its machines on Apple silicon, on the disk of this Mac.',
        'A first machine takes about 50 GB of that disk; each later one takes what its image and its work hold.',
        undefined,
        UNREAD,
        'needed to run machines',
    ],
    [
        'name',
        "This Mac's name",
        'How this Mac is called in your fleet.',
        '',
        'ok',
        ['plain', 'Not set'],
        '',
    ],
    [
        'ready',
        'Ready',
        'Spwn runs. One permission is still missing: Local Network.',
        'Find it in Settings, under Permissions, and in the Inbox under Needs you. Spwn reminds you once per version, never more.',
        'warn',
        ['warn', '1 missing'],
        '',
    ],
];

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

// value: what a step says of its permission, by the state macOS said of it: its state, the tone it is left in once
// value: behind, and what is said after its detail.
const GRANTED: Readonly<
    Record<Exclude<Granting, 'unread'>, readonly [state: State, left: Tone | undefined]>
> = {
    denied: [['bad', 'Denied'], 'warn'],
    granted: [['ok', 'Granted'], 'ok'],
    'not-asked': [['plain', 'Not asked'], undefined],
};

// value: what a step adds to its detail, by the state of its permission, when there is something to add.
const AFTER: Readonly<Partial<Record<Granting, string>>> = {
    denied: 'Turned off: grant it in System Settings, under Privacy & Security.',
};

// value: what a step that asks macOS says while the window does not read the permissions, its Ask drawn closed.
const WAITS = 'Asking waits until this window reads the permissions';

// value: what each step that asks says of its prompt while its Ask is closed, in place of the reference's detail.
const CLOSED: Readonly<Record<string, string>> = {
    'local-network': `A macOS privacy permission. Without it a machine is created and never answers. ${WAITS}.`,
    notifications: `A macOS permission. Its prompt shows once you press Ask. ${WAITS}.`,
};

/**
 * What the Guide is drawn from: the `mac` the shell read, none when it read nothing; and the permissions: the
 * reference's, as the demo draws them, not read, as while the shell has not answered, or as the shell read them.
 */
export type Guided = {
    readonly hypervisor?: 'unread' | Hypervisor;
    readonly mac: Mac | undefined;
    readonly permissions: 'reference' | 'unread' | Permissions;
};

// value: the state macOS said of the permission a step asks for, none for a step that asks for none or the reference.
function granting(id: string, given: Guided): Granting | undefined {
    const permission = ASKED.get(id);
    if (permission === undefined || given.permissions === 'reference') {
        return undefined;
    }
    return given.permissions === 'unread' ? 'unread' : given.permissions[permission];
}

// value: what the step This Mac says of the hypervisor's copy, by the trust the engine read in it.
const HELD: Readonly<Record<Hypervisor['trust'], string>> = {
    'not-placed': 'its copy not placed yet',
    'not-read': 'its copy not read',
    trusted: 'trusted',
    untrusted: 'untrusted: Spwn will not run its copy',
};

// invariant: the step This Mac says the hypervisor as the engine read it, and "not read" while nothing answered; the
// invariant: reference's walk, which reads no engine, says nothing of it.
function hypervised(detail: string, hypervisor: Guided['hypervisor']): string {
    if (hypervisor === undefined) {
        return detail;
    }
    if (hypervisor === 'unread') {
        return `${detail} Tart: not read.`;
    }
    const named =
        hypervisor.version === undefined
            ? hypervisor.name
            : `${hypervisor.name} ${hypervisor.version}`;
    return `${detail} Machines run on ${named}, ${HELD[hypervisor.trust]}.`;
}

function stepped(id: string): string {
    return id === WALK[0]?.[0] ? AROUND.guide : `${AROUND.guide}/${id}`;
}

// invariant: a step that asks macOS for something calls `permissions.ask` on it, the one that names this Mac calls
// invariant: `setup.init` with the name typed, and every other button opens a page: the next step, the first page of
// invariant: Machine once the walk ends, or Permissions. With the permissions not read, as on the engine path whose
// invariant: process lets neither call through, both are drawn closed, each saying what it waits for.
// invariant: a permission read granted or denied offers no Ask: macOS shows no prompt for either, so the step moves on;
// invariant: one not asked is asked by its Ask, open where this window asks it (Notifications), else saying what does.
function asking(id: string, label: string, given: Guided): Action | undefined {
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

function leading(at: number, next: string, given: Guided): readonly Action[] {
    const [id, label] = WALK[at] ?? ['', ''];
    const skip = opening('Skip', next);
    const closed = given.permissions !== 'reference';
    if (id === 'notifications' || id === 'local-network') {
        const ask = asking(id, label, given);
        return ask === undefined ? [opening('Next', next, 'primary'), skip] : [ask, skip];
    }
    if (id === 'name') {
        return [
            call('Save the name', 'setup.init', {
                weight: 'primary',
                ...(closed ? { waits: 'Naming this Mac waits until this window can ask it' } : {}),
            }),
            skip,
        ];
    }
    if (id === 'ready') {
        return [
            opening('Open Spwn', first('machine'), 'primary'),
            opening('Open Permissions', AROUND.settings),
        ];
    }
    return [opening('Next', next, 'primary'), skip];
}

// invariant: Ready never says Spwn runs on a Mac whose chip is not Apple silicon: it says no machine runs there, in the
// invariant: tone of that check. With the permissions not read, it says so, and claims none missing nor granted.
function ready(walk: Walk, mac: State, given: Guided): Walk {
    const [id, label] = walk;
    const needed = walk[6];
    if (mac[0] === 'bad') {
        return [
            id,
            label,
            'Spwn runs no machine on this Mac: its chip is not Apple silicon.',
            'Machines run on Apple silicon alone. Spwn still opens here, and drives the machines of your other Macs once they are paired.',
            'bad',
            mac,
            needed,
        ];
    }
    if (given.permissions === 'unread') {
        return [
            id,
            label,
            'Spwn runs. What macOS lets it do is not read here yet.',
            'Each permission is asked from its own step, and from Settings once Permissions is read there.',
            undefined,
            UNREAD,
            needed,
        ];
    }
    if (given.permissions === 'reference') {
        return walk;
    }
    return summed(walk, given.permissions);
}

// invariant: Ready over the permissions read says the one Spwn needs missing while it is not granted, and not read
// invariant: while it is; every permission granted is All granted, the one needed granted is Ready.
function summed(walk: Walk, permissions: Permissions): Walk {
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
        all ? 'Spwn runs. Every permission is granted.' : 'Spwn runs. Every permission it needs is granted.',
        'Each permission stays in Settings, under Permissions.',
        'ok',
        ['ok', all ? 'All granted' : 'Ready'],
        needed,
    ];
}

// invariant: the step that checks this Mac takes its state from what the shell read, and is left in that tone once
// invariant: behind; a step of a permission not read says so, says why its Ask is closed, and is left in no tone; the
// invariant: name, which the window cannot save there, is left in no tone either; Ready follows both (QA-REAL's
// invariant: findings 7 and 8).
function walked(walk: Walk, given: Guided): Walk {
    const [id, label, says, detail] = walk;
    const needed = walk[6];
    const mac = checked(given.mac);
    if (id === 'this-mac') {
        return [id, label, says, hypervised(detail, given.hypervisor), mac[0], mac, needed];
    }
    if (id === 'ready') {
        return ready(walk, mac, given);
    }
    const state = granting(id, given);
    if (state === 'unread') {
        return [id, label, says, CLOSED[id] ?? detail, undefined, UNREAD, needed];
    }
    if (state !== undefined) {
        const [read, left] = GRANTED[state];
        const after = state === 'not-asked' && id === 'local-network' ? `${ASKS_ITSELF}.` : AFTER[state];
        return [id, label, says, after === undefined ? detail : `${detail} ${after}`, left, read, needed];
    }
    if (given.permissions !== 'reference' && id === 'name') {
        return [id, label, says, detail, undefined, walk[5], needed];
    }
    return walk;
}

/**
 * The Guide of the first launch on the step a page names, as the reference draws it, with this Mac checked from what
 * the shell read and the permissions as `given` says them; none for a step it has not.
 */
export function guided(page: string, given: Guided): PageDocument | undefined {
    const walk = WALK.map((one) => walked(one, given));
    const at = walk.findIndex(([id]) => stepped(id) === page);
    const on = walk[at];
    if (on === undefined) {
        return undefined;
    }
    const [id, label, says, detail] = on;
    const [tone, text] = on[5];
    const needed = on[6];
    const counted = `Step ${String(at + 1)} of ${String(WALK.length)}`;
    return {
        blocks: [
            {
                foot: 'Nothing here is forced: skip any step and Spwn still runs.',
                kind: 'steps',
                on: {
                    actions: leading(at, stepped(WALK[at + 1]?.[0] ?? id), given),
                    detail,
                    label,
                    needed: needed === '' ? counted : `${counted} · ${needed}`,
                    says,
                    ...(id === 'name'
                        ? {
                              field: {
                                  argument: 'name',
                                  label: 'The name of this Mac',
                                  text: 'This Mac',
                              },
                          }
                        : { badge: { text, tone } }),
                },
                steps: walk.map((one, place): Stage => ({
                    current: place === at,
                    label: one[1],
                    opens: stepped(one[0]),
                    ...(place < at && one[4] !== undefined ? { tone: one[4] } : {}),
                })),
                title: 'Welcome to Spwn',
            },
        ],
        says: 'The first launch, one step at a time',
    };
}
