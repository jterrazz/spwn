import type { Asked, Cell, PageDocument, Pick, Tone } from '@spwn/core/extension/display';

import type { Hypervisor } from '../../../application/gateway/engine.ts';
import type {
    Granting,
    Permission,
    Permissions,
    Reached,
} from '../../../application/gateway/shell.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import { badge, call, opening, plain, pressed, quiet } from '../demo/cells.ts';
import { NETWORK, NOT_ALLOWED, paning, triedAs, trying, turning } from './granted.ts';

// value: the hypervisor in use and the programs its copy is placed with, as the hypervisor brick's `tart/place.ts`
// value: runs them; a face reaches no brick of a space (rules I-04 and I-15): the name is the one `hypervisor.show`
// value: answers, said here while nothing answered, and the programs are not on the wire.
const technology = 'Tart';
const fetcher = '/usr/bin/curl';
const unpacker = '/usr/bin/tar';

type Granted = readonly [
    name: string,
    lets: string,
    required: boolean,
    tone: Tone,
    state: string,
    asks: string,
];

// value: what macOS lets Spwn do in the reference: each permission, what it lets Spwn do, whether Spwn needs it,
// value: its state, and the label of the button that asks for it, when one does.
const GRANTS: readonly Granted[] = [
    [
        'Local Network',
        'Spwn reaches the VMs it runs on this Mac and your Macs nearby.',
        true,
        'warn',
        'Missing',
        'Open System Settings',
    ],
    ['Open at login', 'Spwn opens when you log in, in the menu bar.', false, 'ok', 'Granted', ''],
    [
        'Notifications',
        'Spwn tells you when a long act ends or needs you.',
        false,
        'plain',
        'Not asked',
        'Allow',
    ],
    [
        'Touch ID',
        'Touch ID confirms each password or key that leaves this Mac.',
        false,
        'ok',
        'Granted',
        '',
    ],
];

// value: the tabs Settings is cut in, Permissions first, as the foot opens it.
const SETTINGS = [
    { id: 'permissions', label: 'Permissions' },
    { id: 'hypervisor', label: 'Hypervisor' },
] as const;

function tabbed(picked: (typeof SETTINGS)[number]['id']): Pick {
    return { options: SETTINGS, picked };
}

const PERMITTED: PageDocument = {
    actions: [opening('Open the Guide', AROUND.guide)],
    blocks: [
        {
            action: call('Open System Settings', 'permissions.ask', {
                target: 'Local Network',
                weight: 'primary',
            }),
            detail: 'Spwn cannot reach the machines it runs. macOS no longer asks: grant it in System Settings.',
            kind: 'notice',
            title: 'Local Network is missing',
            tone: 'warn',
        },
        {
            columns: ['Permission', 'What it lets Spwn do', 'Needed', 'State', ''],
            kind: 'table',
            none: 'No permission was read.',
            rows: GRANTS.map(([name, lets, required, tone, state, asks]): Cell[] => [
                plain(name),
                quiet(lets),
                quiet(required ? 'Required' : 'Optional'),
                badge(tone, state),
                asks === ''
                    ? quiet('')
                    : pressed(
                          call(asks, 'permissions.ask', {
                              target: name,
                              weight: required ? 'primary' : 'plain',
                          }),
                      ),
            ]),
            title: '',
        },
        {
            kind: 'words',
            text: 'Spwn never asks for Full Disk Access or for the Automation permission of macOS: it is built to work without them. The Guide reopens by itself once per version, and only when a required permission is lost.',
            title: '',
        },
    ],
    says: 'What macOS lets Spwn do · 1 required permission is missing',
    tabs: tabbed('permissions'),
};

type Hypervised = readonly [name: string, runs: string, version: string, state: Cell];

// value: what the state of the hypervisor in use says, by the trust the engine read in its own copy, and while nothing
// value: answered.
const TRUSTED: Readonly<Record<Hypervisor['trust'], readonly [tone: Tone, text: string]>> = {
    'not-placed': ['plain', 'In use · not placed yet'],
    'not-read': ['plain', 'In use · trust not read'],
    trusted: ['ok', 'In use · trusted'],
    untrusted: ['bad', 'In use · untrusted'],
};

// value: the hypervisors of Settings: the one in use, as the engine read its own copy, its version and trust "Not read"
// value: while nothing answered, then the ones to come, listed with no button (the owner, 2026-12-03).
function hypervisors(shown: Hypervisor | undefined): readonly Hypervised[] {
    const [tone, text] = TRUSTED[shown?.trust ?? 'not-read'];
    return [
        [
            shown?.name ?? technology,
            'macOS and Linux machines, on Apple silicon',
            shown?.version ?? 'Not read',
            badge(tone, text),
        ],
        ['KVM', 'Linux machines, on a Linux computer', '', badge('plain', 'After the beta')],
    ];
}

// value: what the hypervisor in use rests on: each part, and what it does for it; the programs its copy is placed with
// value: are the ones its brick runs.
const RESTS: readonly (readonly [part: string, does: string])[] = [
    [
        'Virtualization of macOS',
        `The framework of Apple silicon that ${technology} runs every machine on.`,
    ],
    [
        `Spwn's own copy of ${technology}`,
        "Placed in Spwn's own folder and held to the sha256 its release publishes: any other copy is refused, never run.",
    ],
    [fetcher, 'Fetches that release, over https alone.'],
    [unpacker, 'Unpacks it.'],
];

function hypervisorPage(shown: Hypervisor | undefined): PageDocument {
    return {
        blocks: [
            {
                columns: ['Hypervisor', 'Runs', 'Version', 'State'],
                kind: 'table',
                none: 'No hypervisor was read.',
                rows: hypervisors(shown).map(([name, runs, version, state]): Cell[] => [
                    plain(name),
                    quiet(runs),
                    quiet(version),
                    state,
                ]),
                title: '',
            },
            {
                columns: ['Part', 'What it does'],
                kind: 'table',
                none: `${technology} rests on nothing that was read.`,
                rows: RESTS.map(([part, does]): Cell[] => [plain(part), quiet(does)]),
                title: `What ${technology} rests on`,
            },
            {
                kind: 'words',
                text: 'Spwn runs its machines with one hypervisor. The others are listed as they come, and cannot be chosen yet.',
                title: '',
            },
        ],
        says: `What runs the machines of this Mac · ${technology}`,
        tabs: tabbed('hypervisor'),
    };
}

// value: Permissions where nothing read them: no row is claimed, and the page says where they are read.
const UNPERMITTED: PageDocument = {
    actions: [opening('Open the Guide', AROUND.guide)],
    blocks: [
        {
            kind: 'words',
            text: 'Not read: this window does not read the permissions of this Mac yet. The command spwn permissions list reads them.',
            title: 'What macOS lets Spwn do',
        },
    ],
    says: 'What macOS lets Spwn do · Not read',
    tabs: tabbed('permissions'),
};

// value: each permission macOS gives a read of, by its name in the table, and how its state is said.
const NAMED: Readonly<Record<string, Permission>> = {
    Notifications: 'notifications',
    'Open at login': 'login',
    'Touch ID': 'touch-id',
};

const SAID: Readonly<Record<Granting, readonly [tone: Tone, text: string]>> = {
    denied: ['bad', 'Denied'],
    granted: ['ok', 'Granted'],
    'not-asked': ['plain', 'Not asked'],
    unavailable: ['plain', 'Not on this Mac'],
    unread: ['plain', 'Not read'],
};

// invariant: Local Network's row says what the last try found, as its step does, with Ask wherever a try can tell
// invariant: more, the pane of System Settings where macOS dropped it, and nothing once it went through.
function networkRow(lets: string, found: Reached): Cell[] {
    const [tone, text] = triedAs(found);
    return [
        plain(NETWORK),
        quiet(lets),
        quiet('Required'),
        badge(tone, text),
        found === 'allowed'
            ? quiet('')
            : pressed(found === 'dropped' ? paning('primary') : trying('Ask', 'primary')),
    ];
}

// invariant: the switch Open at login turns the app's login item on where it is not registered and off where it is;
// invariant: an item macOS holds for approval is granted in System Settings, and one not read or not on this Mac has
// invariant: no switch. Notifications never asked offers Allow, which this window asks itself.
function pressedFor(permission: Permission, state: Granting): Cell {
    if (permission === 'login' && (state === 'not-asked' || state === 'granted')) {
        return pressed(
            state === 'granted' ? turning(false, 'Turn off', 'plain') : turning(true, 'Turn on', 'plain'),
        );
    }
    return permission === 'notifications' && state === 'not-asked'
        ? pressed(call('Allow', 'permissions.ask', { target: 'Notifications' }))
        : quiet('');
}

// invariant: a permission is said as macOS said it, and Local Network as the last try found it; the buttons left are
// invariant: Allow for Notifications never asked, which this window asks itself, the switch Open at login, and Local
// invariant: Network's.
function readPage(permissions: Permissions): PageDocument {
    const found = permissions['local-network'];
    const missing = found === 'dropped';
    return {
        actions: [opening('Open the Guide', AROUND.guide)],
        blocks: [
            ...(missing
                ? [
                      {
                          action: paning('primary'),
                          detail: `Spwn cannot reach the machines it runs. ${NOT_ALLOWED}.`,
                          kind: 'notice' as const,
                          title: 'Local Network is not allowed',
                          tone: 'warn' as const,
                      },
                  ]
                : []),
            {
                columns: ['Permission', 'What it lets Spwn do', 'Needed', 'State', ''],
                kind: 'table',
                none: 'No permission was read.',
                rows: GRANTS.map(([name, lets, required]): Cell[] => {
                    const permission = NAMED[name];
                    if (permission === undefined) {
                        return networkRow(lets, found);
                    }
                    const state = permissions[permission];
                    const [tone, text] = SAID[state];
                    return [
                        plain(name),
                        quiet(lets),
                        quiet(required ? 'Required' : 'Optional'),
                        badge(tone, text),
                        pressedFor(permission, state),
                    ];
                }),
                title: '',
            },
        ],
        says: `What macOS lets Spwn do · ${missing ? '1 required permission is missing' : triedAs(found)[1]}`,
        tabs: tabbed('permissions'),
    };
}

/**
 * Settings under the tab asked: Permissions as first asked, the reference's, not read, or as the shell read them, as
 * `permissions` says, or the hypervisor, as the engine read it when it answered `shown`.
 */
export function settings(
    asked: Asked,
    permissions: 'reference' | 'unread' | Permissions,
    shown?: Hypervisor,
): PageDocument {
    if (asked.tabs === 'hypervisor') {
        return hypervisorPage(shown);
    }
    if (permissions === 'reference') {
        return PERMITTED;
    }
    return permissions === 'unread' ? UNPERMITTED : readPage(permissions);
}
