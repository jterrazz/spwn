import type { Action, Asked, Cell, PageDocument, Pick, Stage, Tone } from '@spwn/core/extension/display';

import type { Mac } from '../../../application/gateway/shell.ts';
import { AROUND, first } from '../../../application/navigation/state.ts';
import { ago, badge, call, marked, opening, plain, pressed, quiet } from './cells.ts';

type Device = readonly [name: string, opens: string, seen: number];

// value: the devices of the reference: each its name, what it may open, and how long ago it was seen, in minutes.
const DEVICES: readonly Device[] = [
    ['Phone', 'spwn-api · terminal', 2],
    ['Tablet', 'terminal', 1440],
];

/** The devices this Mac lets into its machines, as the reference draws them. */
export const PAIRED: PageDocument = {
    actions: [call('Add a device', 'devices.pair', { weight: 'primary' })],
    blocks: [
        {
            columns: ['Device', 'Key', 'May open', 'Last seen', ''],
            kind: 'table',
            none: 'No device is let in.',
            rows: DEVICES.map(([name, opens, seen]): Cell[] => [
                marked('phone', name),
                quiet('its public key'),
                quiet(opens),
                { at: ago(seen), kind: 'instant' },
                pressed(
                    call('Remove', 'devices.forget', {
                        asks: { input: 'name', kind: 'name' },
                        target: name,
                        weight: 'danger',
                    }),
                ),
            ]),
            title: '',
        },
    ],
    none: 'A device appears here once it is added.',
    says: 'The other devices this Mac lets into its machines',
};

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

/** What macOS lets Spwn do, as the reference draws it: what is missing first, then every permission. */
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

// value: the hypervisors of Settings: Tart, the one in use, at the release the engine places and holds to its sum,
// then the ones to come, listed with no button, since none can be chosen yet (the owner, 2026-12-03).
const HYPERVISORS: readonly Hypervised[] = [
    ['Tart', 'macOS and Linux machines, on Apple silicon', '2.42.0', badge('ok', 'In use · trusted')],
    ['KVM', 'Linux machines, on a Linux computer', '', badge('plain', 'After the beta')],
];

// value: what Tart rests on: each part, and what it does for it.
const RESTS: readonly (readonly [part: string, does: string])[] = [
    [
        'Virtualization of macOS',
        'The framework of Apple silicon that Tart runs every machine on.',
    ],
    [
        "Spwn's own copy of Tart",
        "Placed in Spwn's own folder and held to the sha256 its release publishes: any other copy is refused, never run.",
    ],
    ['/usr/bin/curl', 'Fetches that release, over https alone.'],
    ['/usr/bin/tar', 'Unpacks it.'],
];

/** What runs the machines of this Mac: the hypervisor in use, what it rests on, and the ones to come. */
const HYPERVISOR: PageDocument = {
    blocks: [
        {
            columns: ['Hypervisor', 'Runs', 'Version', 'State'],
            kind: 'table',
            none: 'No hypervisor was read.',
            rows: HYPERVISORS.map(([name, runs, version, state]): Cell[] => [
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
            none: 'Tart rests on nothing that was read.',
            rows: RESTS.map(([part, does]): Cell[] => [plain(part), quiet(does)]),
            title: 'What Tart rests on',
        },
        {
            kind: 'words',
            text: 'Spwn runs its machines with one hypervisor. The others are listed as they come, and cannot be chosen yet.',
            title: '',
        },
    ],
    says: 'What runs the machines of this Mac · Tart 2.42.0, trusted',
    tabs: tabbed('hypervisor'),
};

/** Settings under the tab asked: Permissions as first asked, or the hypervisor. */
export function settings(asked: Asked): PageDocument {
    return asked.tabs === 'hypervisor' ? HYPERVISOR : PERMITTED;
}

// value: the room a first machine takes on the disk of this Mac, in bytes, which the Guide asks of it: a macOS image of
// Tart unpacks to about 50 GB.
const ROOM = 50_000_000_000;

const GB = 1_000_000_000;

// invariant: the step that checks this Mac says what the shell read: a chip that is not Apple silicon first, since no
// machine runs there, then a disk with less than the room of a first machine, and "Not read" when nothing was read,
// never a check passed.
function checked(mac: Mac | undefined): readonly [tone: Tone, text: string] {
    if (mac === undefined) {
        return ['plain', 'Not read'];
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
    state: readonly [tone: Tone, text: string],
    needed: string,
];

// value: the steps of the Guide of the reference: each its name, what it says and the detail of it, the tone it is
// value: left in once behind, its state, and what is needed of it.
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
        ['plain', 'Not read'],
        'needed to run machines',
    ],
    [
        'name',
        "This Mac's name",
        'How this Mac is called in your fleet.',
        'You can change it later in Settings.',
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

function stepped(id: string): string {
    return id === WALK[0]?.[0] ? AROUND.guide : `${AROUND.guide}/${id}`;
}

// invariant: a step that asks macOS for something calls `permissions.ask` on it, the one that names this Mac calls
// invariant: `setup.init` with the name typed, and every other button opens a page: the next step, the first page of
// invariant: Machine once the walk ends, or Permissions.
function leading(at: number, next: string): readonly Action[] {
    const [id, label] = WALK[at] ?? ['', ''];
    const skip = opening('Skip', next);
    if (id === 'notifications' || id === 'local-network') {
        return [call('Ask', 'permissions.ask', { target: label, weight: 'primary' }), skip];
    }
    if (id === 'name') {
        return [call('Save the name', 'setup.init', { weight: 'primary' }), skip];
    }
    if (id === 'ready') {
        return [
            opening('Open Spwn', first('machine'), 'primary'),
            opening('Open Permissions', AROUND.settings),
        ];
    }
    return [opening('Next', next, 'primary'), skip];
}

// invariant: the step that checks this Mac takes its state from what the shell read, and is left in that tone once
// behind; every other step's state is the reference's.
function walked(walk: Walk, mac: Mac | undefined): Walk {
    if (walk[0] !== 'this-mac') {
        return walk;
    }
    const state = checked(mac);
    return [walk[0], walk[1], walk[2], walk[3], state[0], state, walk[6]];
}

/**
 * The Guide of the first launch on the step a page names, as the reference draws it, with this Mac checked from the
 * `mac` the shell read; none for a step it has not.
 */
export function guided(page: string, mac: Mac | undefined): PageDocument | undefined {
    const walk = WALK.map((one) => walked(one, mac));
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
                    actions: leading(at, stepped(WALK[at + 1]?.[0] ?? id)),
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
