import { AROUND, first } from '../../../application/navigation/state.ts';
import type { Action, Cell, PageDocument, Tone } from '../../../application/page/document.ts';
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
                        asks: {
                            detail: 'Its key is forgotten, and it opens nothing on this Mac until it is added again.',
                            kind: 'name',
                            label: 'Remove the device',
                            title: `Remove ${name}?`,
                        },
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
        'Ask',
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

/** What macOS lets Spwn do, as the reference draws it: what is missing first, then every permission. */
export const PERMITTED: PageDocument = {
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
};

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
// invariant: `init` with the name typed, and every other button opens a page: the next step, the first page of
// invariant: Machine once the walk ends, or Permissions.
function leading(at: number, next: string): readonly Action[] {
    const [id, label] = WALK[at] ?? ['', ''];
    const skip = opening('Skip', next);
    if (id === 'notifications' || id === 'local-network') {
        return [call('Ask', 'permissions.ask', { target: label, weight: 'primary' }), skip];
    }
    if (id === 'name') {
        return [call('Save the name', 'init', { weight: 'primary' }), skip];
    }
    if (id === 'ready') {
        return [
            opening('Open Spwn', first('machine'), 'primary'),
            opening('Open Permissions', AROUND.settings),
        ];
    }
    return [opening('Next', next, 'primary'), skip];
}

/** The Guide of the first launch on the step a page names, as the reference draws it; none for a step it has not. */
export function guided(page: string): PageDocument | undefined {
    const at = WALK.findIndex(([id]) => stepped(id) === page);
    const on = WALK[at];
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
                steps: WALK.map((walk, place) => ({
                    current: place === at,
                    label: walk[1],
                    opens: stepped(walk[0]),
                    tone: place < at ? walk[4] : undefined,
                })),
                title: 'Welcome to Spwn',
            },
        ],
        says: 'The first launch, one step at a time',
    };
}
