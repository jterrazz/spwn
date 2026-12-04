import type { Cell, PageDocument } from '@spwn/core/extension/display';

import { ago, call, marked, pressed, quiet } from './cells.ts';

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
