import type { Asked, Cell, PageDocument, Pick, Tone } from '@spwn/core/extension/display';

import { AROUND } from '../../../application/navigation/state.ts';
import { badge, call, opening, plain, pressed, quiet } from './cells.ts';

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

// value: the hypervisors of Settings: Tart, the one in use, whose version and trust the demo never reads (the engine
// value: reads them of its own copy), then the ones to come, listed with no button (the owner, 2026-12-03).
const HYPERVISORS: readonly Hypervised[] = [
    [
        'Tart',
        'macOS and Linux machines, on Apple silicon',
        'Not read',
        badge('plain', 'In use · trust not read'),
    ],
    ['KVM', 'Linux machines, on a Linux computer', '', badge('plain', 'After the beta')],
];

// value: what Tart rests on: each part, and what it does for it.
const RESTS: readonly (readonly [part: string, does: string])[] = [
    ['Virtualization of macOS', 'The framework of Apple silicon that Tart runs every machine on.'],
    [
        "Spwn's own copy of Tart",
        "Placed in Spwn's own folder and held to the sha256 its release publishes: any other copy is refused, never run.",
    ],
    ['/usr/bin/curl', 'Fetches that release, over https alone.'],
    ['/usr/bin/tar', 'Unpacks it.'],
];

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
    says: 'What runs the machines of this Mac · Tart',
    tabs: tabbed('hypervisor'),
};

/** Settings under the tab asked: Permissions as first asked, or the hypervisor. */
export function settings(asked: Asked): PageDocument {
    return asked.tabs === 'hypervisor' ? HYPERVISOR : PERMITTED;
}
