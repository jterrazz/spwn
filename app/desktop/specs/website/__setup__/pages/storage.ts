import type { Asked, Block, Cell, PageDocument } from '@spwn/core/extension/display';

import {
    amount,
    call,
    dotted,
    gigabytes,
    marked,
    pressed,
    quiet,
} from '../../../../src/infrastructure/outbound/demo/cells.ts';
import { housed } from '../../../../src/infrastructure/outbound/demo/houses.ts';
import { scope, scoped, shows } from './scoped.ts';

type Row = { readonly cells: readonly Cell[]; readonly on: string };

function freed(plugin: string, goes: string, size: number): Cell[] {
    return [
        marked('plugin', plugin),
        quiet(goes),
        amount(gigabytes(size)),
        pressed(call('Free', 'storage.free', { target: plugin })),
    ];
}

function erased(plugin: string, goes: string, size: number): Cell[] {
    return [
        marked('plugin', plugin),
        quiet(goes),
        amount(gigabytes(size)),
        pressed(
            call('Erase', 'storage.erase', {
                asks: { input: 'confirm', kind: 'name' },
                target: plugin,
                weight: 'danger',
            }),
        ),
    ];
}

type Disk = {
    readonly colour: string;
    readonly image: string;
    readonly name: string;
    readonly used: number;
    readonly whole: number;
};

function disk({ colour, image, name, used, whole }: Disk): Row {
    const opens = name === 'demo' ? undefined : housed(name);
    return {
        cells: [
            dotted(colour, name, opens),
            quiet(image),
            { amount: gigabytes(used, whole), kind: 'meter', measure: 4, whole: true },
        ],
        on: name,
    };
}

const DISKS: readonly Row[] = [
    { colour: 'blue', image: 'Ubuntu 24.04', name: 'linux-dev', used: 41, whole: 64 },
    { colour: 'purple', image: 'macOS 26', name: 'macos-dev', used: 63, whole: 80 },
    { colour: 'teal', image: 'Ubuntu 24.04', name: 'demo', used: 18, whole: 32 },
].map((known) => disk(known));

const REBUILT: Block = {
    aside: { kind: 'text', quiet: true, text: 'by plugin · nothing of yours is lost' },
    columns: ['Plugin', 'What goes', 'Size', ''],
    kind: 'table',
    none: 'Nothing can be rebuilt.',
    rows: [
        freed('docker', 'images and build cache', 18),
        freed('xcode', 'derived data', 12),
        freed('homebrew', 'downloads', 5),
        freed('npm', 'npm cache', 3),
    ],
    title: 'Can be rebuilt',
};

const FACTORY: Block = {
    aside: {
        kind: 'text',
        quiet: true,
        text: 'its name is typed to confirm · refused while it runs',
    },
    columns: ['Plugin', 'What goes', 'Size', ''],
    kind: 'table',
    none: 'No app holds data of its own.',
    rows: [
        erased('slack', 'its sign-in, its cache, its settings', 3.4),
        erased('zed', 'its settings and history', 1.2),
    ],
    title: "An app's data, back to factory",
};

// value: what This Mac's disk holds, by kind, in gigabytes, in the order of the bar; what is left of 994 is free.
const HELD = [
    ['System', 48],
    ['Apps', 86],
    ['Your data', 96],
    ['Machine disks', 122],
    ['Images', 22],
    ['Caches', 27],
    ['Logs', 6],
    ['Leftovers', 5],
] as const;
const DISK = 994;

/** Storage as the target accepted on 2026-11-30 draws it: This Mac's disk by kind, then what can be given back. */
export function storage(asked: Asked): PageDocument {
    const picked = scoped(asked);
    const used = HELD.reduce((sum, [, size]) => sum + size, 0);
    const blocks: Block[] = [
        {
            kind: 'shares',
            parts: HELD.map(([label, size]) => ({ amount: gigabytes(size), label })),
            rest: { amount: gigabytes(DISK - used), label: 'Free' },
        },
        REBUILT,
        FACTORY,
        {
            aside: { kind: 'text', quiet: true, text: 'each machine, whole' },
            columns: ['Machine', 'Image', 'Disk'],
            kind: 'table',
            none: 'No machine has a disk here.',
            rows: DISKS.filter((row) => shows(row.on, picked)).map((row) => row.cells),
            title: 'Machine disks',
        },
    ];
    return {
        actions: [
            call(`Free ${String(38)} GB`, 'storage.free', { weight: 'primary' }),
            call('Move a folder', 'storage.move', {
                waits: 'Waits for the sheet that picks the folder to move.',
            }),
        ],
        blocks,
        says: `This Mac · ${String(used)} GB used of ${String(DISK)} GB`,
        scope: scope(picked),
    };
}
