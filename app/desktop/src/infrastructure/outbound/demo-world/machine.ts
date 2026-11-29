import type { Asked } from '../../../application/gateway/engine.ts';
import type { Block, Cell, PageDocument, Tile } from '../../../application/page/document.ts';
import {
    amount,
    badge,
    call,
    count,
    dotted,
    gigabytes,
    marked,
    meter,
    opening,
    percent,
    quiet,
    spark,
    tile,
} from './cells.ts';
import { housed } from './houses.ts';

// value: the spans a page that measures offers, each with how far its seeds are moved from the reference's, so a
// value: span picked draws another series; the first is the reference's own.
const SPANS = [
    { id: '6m', label: '6 min', moved: 0 },
    { id: '1h', label: '1 h', moved: 3 },
    { id: '24h', label: '24 h', moved: 8 },
] as const;

// value: the four measures of the reference, in the order a page takes its colours: each its title, its reading,
// value: the seed of its series and the value a full bar stands for.
function measures(moved: number): readonly Tile[] {
    return [
        tile('CPU', percent(38), { ceiling: 100, measure: 1, seed: 7 + moved }),
        tile('Memory', gigabytes(21.4, 32, 'normal'), {
            ceiling: 32,
            measure: 2,
            seed: 23 + moved,
        }),
        tile(
            'Disk',
            { note: 'written', unit: 'MB/s', value: 12 },
            { ceiling: 40, measure: 3, seed: 41 + moved },
        ),
        tile(
            'Network',
            { note: 'in', unit: 'MB/s', value: 2.1 },
            { ceiling: 8, measure: 4, seed: 59 + moved },
        ),
    ];
}

type Listed = { readonly cells: readonly Cell[]; readonly name: string };

// value: the fleet of the reference: two Macs and three machines, one of them stopped, which has no point to draw.
const FLEET: readonly Listed[] = [
    {
        cells: [
            marked('mac', 'This Mac', housed('This Mac')),
            quiet('MacBook Pro · macOS 26'),
            spark(3, 38),
            meter(21.4, 32),
            badge('ok', 'Online'),
        ],
        name: 'This Mac',
    },
    {
        cells: [
            dotted('blue', 'linux-dev', housed('linux-dev')),
            quiet('Linux workspace · on This Mac'),
            spark(11, 22),
            meter(6.1, 16),
            badge('ok', 'Running'),
        ],
        name: 'linux-dev',
    },
    {
        cells: [
            dotted('purple', 'macos-dev', housed('macos-dev')),
            quiet('macOS workspace · on This Mac'),
            spark(29, 11),
            meter(8.3, 16),
            badge('ok', 'Running'),
        ],
        name: 'macos-dev',
    },
    {
        cells: [
            dotted('teal', 'demo'),
            quiet('Linux workspace · on Mac mini'),
            quiet('no point'),
            quiet('not running'),
            badge('plain', 'Stopped'),
        ],
        name: 'demo',
    },
    {
        cells: [
            marked('mac', 'Mac mini', housed('Mac mini')),
            quiet('Mac mini · always on'),
            spark(5, 6),
            meter(3.5, 16),
            badge('ok', 'Online'),
        ],
        name: 'Mac mini',
    },
];

const BUSIEST: readonly Listed[] = [
    {
        cells: [
            { kind: 'text', quiet: false, text: 'node' },
            dotted('blue', 'linux-dev'),
            amount(percent(41)),
            amount(gigabytes(1.2)),
        ],
        name: 'linux-dev',
    },
    {
        cells: [
            { kind: 'text', quiet: false, text: 'Xcode' },
            marked('mac', 'This Mac'),
            amount(percent(18)),
            amount(gigabytes(3.4)),
        ],
        name: 'This Mac',
    },
    {
        cells: [
            { kind: 'text', quiet: false, text: 'zed' },
            dotted('purple', 'macos-dev'),
            amount(percent(6)),
            amount(gigabytes(0.9)),
        ],
        name: 'macos-dev',
    },
    {
        cells: [
            { kind: 'text', quiet: false, text: 'sshd' },
            marked('mac', 'Mac mini'),
            amount(percent(1)),
            amount(gigabytes(0.1)),
        ],
        name: 'Mac mini',
    },
];

// value: the scope that holds every machine.
const EVERY = 'all';

function scoped(listed: readonly Listed[], scope: string): (readonly Cell[])[] {
    return listed.filter((row) => scope === EVERY || row.name === scope).map((row) => row.cells);
}

function fleet(title: string, scope: string): Block {
    return {
        columns: ['Machine', 'Kind', 'CPU', 'Memory', 'State'],
        kind: 'table',
        none: 'No Mac is listed.',
        rows: scoped(FLEET, scope),
        title,
    };
}

/**
 * What waits for the owner, as the page that opens Machine says it: what was found, a sentence more of it, and the
 * page it is answered on, under the title of its entry.
 */
export type Need = {
    readonly detail: string;
    readonly opens: { readonly page: string; readonly title: string };
    readonly says: string;
};

/** The page that opens Machine, as the reference draws it, with the first thing that waits for the owner. */
export function overview(need: Need | undefined): PageDocument {
    const [cpu, memory] = measures(0);
    const needs: Block[] =
        need === undefined
            ? []
            : [
                  {
                      action: opening(`Open ${need.opens.title}`, need.opens.page),
                      detail: need.detail,
                      kind: 'notice',
                      title: need.says,
                      tone: 'warn',
                  },
              ];
    return {
        actions: [
            call('New machine', 'machines.create', { weight: 'primary' }),
            call('Add a Mac', 'devices.pair'),
        ],
        blocks: [
            ...needs,
            {
                kind: 'tiles',
                tiles: [
                    tile('Running', count(2, { of: 3, things: 'machines' })),
                    ...(cpu === undefined || memory === undefined ? [] : [cpu, memory]),
                    tile('Disk', gigabytes(412, 994), { ceiling: 994, measure: 3, seed: 41 }),
                ],
            },
            fleet('Fleet', EVERY),
        ],
        none: 'A Mac appears here as soon as one is paired.',
        says: '2 Macs · 3 machines · 1 thing needs you',
    };
}

/**
 * The page that measures every machine, as the reference draws it, under the span and the scope asked: a span draws
 * its own series, and a scope keeps the rows of one machine.
 */
export function measured(asked: Asked): PageDocument {
    const span = SPANS.find((known) => known.id === asked.span) ?? SPANS[0];
    const scope = FLEET.some((row) => row.name === asked.scope) ? (asked.scope ?? EVERY) : EVERY;
    return {
        blocks: [
            { kind: 'tiles', tiles: measures(span.moved) },
            fleet('By machine', scope),
            {
                columns: ['Process', 'Machine', 'CPU', 'Memory'],
                kind: 'table',
                none: 'No process is listed.',
                rows: scoped(BUSIEST, scope),
                title: 'Busiest',
            },
        ],
        none: 'What a machine reports appears here as soon as it does.',
        says: `This Mac and 2 running machines · last ${span.label}`,
        scope: {
            options: [
                { id: EVERY, label: 'All machines' },
                ...['This Mac', 'linux-dev', 'macos-dev', 'Mac mini', 'demo'].map((name) => ({
                    id: name,
                    label: name,
                })),
            ],
            picked: scope,
        },
        span: { options: SPANS.map(({ id, label }) => ({ id, label })), picked: span.id },
    };
}
