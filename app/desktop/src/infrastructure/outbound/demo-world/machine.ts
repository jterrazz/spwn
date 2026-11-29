import type { Block, Cell, PageDocument, Tile } from '../../../application/page/document.ts';
import { act, badge, dotted, marked, meter, paged, plain, quiet, spark, tile } from './cells.ts';
import { housed } from './navigation.ts';

// value: the four figures of the reference, the same on the page that opens Machine and on the one that measures.
const CPU = tile('CPU', '38', '%', { colour: 'blue', seed: 7 });
const MEMORY = tile('Memory', '21.4', 'of 32 GB · normal', { colour: 'purple', seed: 23 });
const WRITTEN = tile('Disk', '12', 'MB/s written', { colour: 'teal', seed: 41 });
const NETWORK = tile('Network', '2.1', 'MB/s in', { colour: 'indigo', seed: 59 });
const MEASURES: readonly Tile[] = [CPU, MEMORY, WRITTEN, NETWORK];

// value: the fleet of the reference: two Macs and three machines, one of them stopped, which has no point to draw.
const FLEET: readonly (readonly Cell[])[] = [
    [
        marked('mac', 'This Mac', housed('This Mac')),
        quiet('MacBook Pro · macOS 26'),
        spark(3, 'blue', '38 %'),
        meter(67, 'purple', '21.4 GB'),
        badge('ok', 'Online'),
    ],
    [
        dotted('blue', 'linux-dev', housed('linux-dev')),
        quiet('Linux workspace · on This Mac'),
        spark(11, 'blue', '22 %'),
        meter(38, 'purple', '6.1 GB'),
        badge('ok', 'Running'),
    ],
    [
        dotted('purple', 'macos-dev', housed('macos-dev')),
        quiet('macOS workspace · on This Mac'),
        spark(29, 'blue', '11 %'),
        meter(52, 'purple', '8.3 GB'),
        badge('ok', 'Running'),
    ],
    [
        dotted('teal', 'demo'),
        quiet('Linux workspace · on Mac mini'),
        quiet('no point'),
        quiet('not running'),
        badge('plain', 'Stopped'),
    ],
    [
        marked('mac', 'Mac mini', housed('Mac mini')),
        quiet('Mac mini · always on'),
        spark(5, 'blue', '6 %'),
        meter(22, 'purple', '3.5 GB'),
        badge('ok', 'Online'),
    ],
];

function fleet(title: string): Block {
    return {
        columns: ['Machine', 'Kind', 'CPU', 'Memory', 'State'],
        ends: [2, 3],
        kind: 'table',
        none: 'No Mac is listed.',
        rows: FLEET,
        title,
    };
}

const BUSIEST: Block = {
    columns: ['Process', 'Machine', 'CPU', 'Memory'],
    ends: [2, 3],
    kind: 'table',
    none: 'No process is listed.',
    rows: [
        [plain('node'), dotted('blue', 'linux-dev'), plain('41 %'), plain('1.2 GB')],
        [plain('Xcode'), marked('mac', 'This Mac'), plain('18 %'), plain('3.4 GB')],
        [plain('zed'), dotted('purple', 'macos-dev'), plain('6 %'), plain('0.9 GB')],
        [plain('sshd'), marked('mac', 'Mac mini'), plain('1 %'), plain('0.1 GB')],
    ],
    title: 'Busiest',
};

/** The page that opens Machine, as the reference draws it. */
export const OVERVIEW: PageDocument = {
    actions: [act('New machine', 'machines.new', 'primary'), act('Add a Mac', 'macs.add')],
    blocks: [
        {
            action: act('Open Accounts', `open:${paged('machine', 'Accounts')}`),
            detail: 'Sign in again so its pushes keep working.',
            kind: 'notice',
            title: 'GitHub sign-in expired on linux-dev',
            tone: 'warn',
        },
        {
            kind: 'tiles',
            tiles: [
                tile('Running', '2', 'of 3 machines'),
                CPU,
                MEMORY,
                tile('Disk', '412', 'of 994 GB', { colour: 'teal', seed: 41 }),
            ],
        },
        fleet('Fleet'),
    ],
    says: '2 Macs · 3 machines · 1 thing needs you',
};

/** The page that measures every machine, as the reference draws it: over all of them, the last six minutes. */
export const MEASURED: PageDocument = {
    blocks: [{ kind: 'tiles', tiles: MEASURES }, fleet('By machine'), BUSIEST],
    says: 'This Mac and 2 running machines · last 6 min',
    scope: {
        intent: 'scope',
        options: ['All machines', 'This Mac', 'linux-dev', 'macos-dev', 'Mac mini', 'demo'],
        picked: 0,
    },
    span: { intent: 'span', options: ['6 min', '1 h', '24 h'], picked: 0 },
};
