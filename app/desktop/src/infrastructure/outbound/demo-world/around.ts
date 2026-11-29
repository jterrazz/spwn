import { AROUND } from '../../../application/navigation/state.ts';
import type { Cell, PageDocument, Tone } from '../../../application/page/document.ts';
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
