import type { Asked, Cell, PageDocument } from '@spwn/core/extension/display';

import {
    badge,
    call,
    dotted,
    marked,
    plain,
    pressed,
    quiet,
} from '../../../../src/infrastructure/outbound/demo/cells.ts';
import { scope, scoped, shows } from './scoped.ts';

type Row = { readonly cells: readonly Cell[]; readonly on: string };

function shared(port: string, on: string, sharing: boolean): Cell {
    return pressed(
        sharing
            ? call('Stop sharing', 'ports.unshare', { arguments: { machine: on }, target: port })
            : call('Share', 'ports.share', { arguments: { machine: on }, target: port }),
    );
}

// value: the ports of the target accepted on 2026-11-30: each port, the machine it listens on, its program, who
// value: reaches it and the port reserved for it.
const PORTS: readonly Row[] = [
    {
        cells: [
            plain('5173'),
            dotted('blue', 'linux-dev'),
            quiet('vite'),
            badge('plain', 'Private'),
            quiet('your devices'),
            quiet('40001'),
            shared('5173', 'linux-dev', true),
        ],
        on: 'linux-dev',
    },
    {
        cells: [
            plain('3000'),
            dotted('blue', 'linux-dev'),
            quiet('node'),
            badge('plain', 'Local'),
            quiet('this computer only'),
            quiet('40002'),
            shared('3000', 'linux-dev', false),
        ],
        on: 'linux-dev',
    },
    {
        cells: [
            plain('8081'),
            dotted('purple', 'macos-dev'),
            quiet('expo'),
            badge('warn', 'Public'),
            quiet('anyone with the link'),
            quiet('40003'),
            shared('8081', 'macos-dev', true),
        ],
        on: 'macos-dev',
    },
    {
        cells: [
            plain('22'),
            marked('mac', 'This Mac'),
            quiet('sshd'),
            badge('plain', 'Local'),
            quiet('this computer only'),
            quiet('none'),
            quiet(''),
        ],
        on: 'This Mac',
    },
];

/** Ports as the target accepted on 2026-11-30 draws it: every port that listens, under the scope picked. */
export function ports(asked: Asked): PageDocument {
    const picked = scoped(asked);
    return {
        actions: [
            call('Share a port', 'ports.share', {
                waits: 'Waits for the sheet that picks the port to share.',
                weight: 'primary',
            }),
        ],
        blocks: [
            {
                columns: [
                    'Port',
                    'Machine',
                    'Program',
                    'Audience',
                    'Who reaches it',
                    'Reserved',
                    '',
                ],
                kind: 'table',
                none: 'No port listens here.',
                rows: PORTS.filter((row) => shows(row.on, picked)).map((row) => row.cells),
                title: '',
            },
        ],
        says: 'Every port that listens, in the class of who reaches it',
        scope: scope(picked),
    };
}
