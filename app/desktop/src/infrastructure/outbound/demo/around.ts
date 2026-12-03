import type { Action, Cell, PageDocument, Stage, Tone } from '@spwn/core/extension/display';

import type { Mac } from '../../../application/gateway/shell.ts';
import { AROUND, first } from '../../../application/navigation/state.ts';
import { ago, call, marked, opening, pressed, quiet } from './cells.ts';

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

// value: the room a first machine takes on the disk of this Mac, in bytes, which the Guide asks of it: a macOS image of
// value: Tart unpacks to about 50 GB.
const ROOM = 50_000_000_000;

const GB = 1_000_000_000;

// invariant: the step that checks this Mac says what the shell read: a chip that is not Apple silicon first, since no
// invariant: machine runs there, then a disk with less than the room of a first machine, and "Not read" when nothing
// invariant: was read, never a check passed.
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
// invariant: behind; every other step's state is the reference's.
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
