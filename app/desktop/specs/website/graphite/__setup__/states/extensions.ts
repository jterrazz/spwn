import type { Decided, Part, State } from '../state.ts';

// value: the Extensions page, each part drawn by the same selector on both sides.
const PAGE_PARTS: readonly Part[] = [
    ['head', '.ph', '.ph'],
    ['card', '.egrid .ecard', '.egrid .ecard'],
    ['detail', '#ext-detail', '#ext-detail'],
    ['level', '.tree .trow', '.tree .trow'],
    ['change', '.tree .trow .btn', '.tree .trow .btn'],
];

// value: an extension's tab inside the machine's page: its sections, the usage chart and its spans, the origin glyph of
// value: its Setting.
const TAB_PARTS: readonly Part[] = [
    ['section', '.in .sx', '.in .sx'],
    ['chart', '.chart .bars', '.chart .bars'],
    ['span', '.sx .seg button', '.sx .seg button'],
    ['origin', '.sx .og', '.sx .og'],
];

// value: the parts the fleet gateway does not serve yet, so the tab draws their empty state on the fixture
// value: too: Usage's "What uses it" and "Its history", Network's sign-in line and its ports. Each later part moves by
// value: their height. Still false until a gateway read serves these bodies; every other part stays measured.
const UNSERVED =
    'the fleet gateway serves no read for this body yet (what uses it, its history, the sign-in line, the ports), so the tab draws its empty state on every source; still false until a fleet read serves it';

// value: the words of the frame differ by the bodies UNSERVED names, and only those.
const WORDS: Decided = [
    'text',
    "the bodies no gateway read serves say their empty state in place of the demo's sign-in line, ports, what uses it and history",
];

const BODY_DECIDED: Readonly<Record<'network' | 'usage', readonly Decided[]>> = {
    network: [
        ['section01', UNSERVED],
        ['section02', UNSERVED],
        ['section03', UNSERVED],
        ['origin01', UNSERVED],
    ],
    usage: [
        ['section03', UNSERVED],
        ['section04', UNSERVED],
        ['section05', UNSERVED],
        ['origin01', UNSERVED],
    ],
};

const IDS = [
    'passwords',
    'accounts',
    'usage',
    'storage',
    'network',
    'awake',
    'virtual',
    'backups',
    'servers',
] as const;

export const STATES: readonly State[] = [
    {
        decided: [],
        demo: '/extensions',
        id: 'extensions',
        lot: 'extensions',
        parts: PAGE_PARTS,
        route: '#/extensions',
        widths: [1440, 390],
    },
    ...IDS.map((id): State => ({
        decided: [],
        demo: `/extensions/${id}`,
        id: `extension-${id}`,
        lot: 'extensions',
        parts: PAGE_PARTS,
        route: `#/extensions/${id}`,
        widths: id === 'network' ? [1440, 390] : [1440],
    })),
    ...(['usage', 'network'] as const).map((id): State => ({
        decided: [WORDS, ...BODY_DECIDED[id]],
        demo: `/machine/development-linux/${id}`,
        id: `tab-${id}`,
        lot: 'extensions',
        parts: TAB_PARTS,
        route: `#/machine/development-linux/${id}`,
        widths: [1440, 390],
    })),
];
