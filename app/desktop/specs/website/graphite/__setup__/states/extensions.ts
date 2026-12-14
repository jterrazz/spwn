import type { Decided, Part, State } from '../state.ts';

// value: the Extensions page, each part drawn by the same selector on both sides.
const PAGE_PARTS: readonly Part[] = [
    ['head', '.ph', '.ph'],
    ['card', '.egrid .ecard', '.egrid .ecard'],
    ['detail', '#ext-detail', '#ext-detail'],
    ['level', '.tree .trow', '.tree .trow'],
    ['change', '.tree .trow .btn', '.tree .trow .btn'],
];

// value: an extension's tab: its sections, the usage chart and its spans, the origin glyph of its Setting.
const TAB_PARTS: readonly Part[] = [
    ['section', '.in .sx', '.in .sx'],
    ['chart', '.chart .bars', '.chart .bars'],
    ['span', '.sx .seg button', '.sx .seg button'],
    ['origin', '.sx .og', '.sx .og'],
];

// value: until the machine page lands (lot UI-7), the tab is drawn alone (`?alone`) under a stand-in as tall as the
// value: demo's header and tab bar, so the frame says the header's and the tab bar's words on the demo alone.
const ALONE: Decided = [
    'text',
    "the machine's header and its tab bar are lot UI-7's: until it lands the tab is drawn alone under a stand-in of their height, so the frame's words differ by theirs alone; the tab's own words are proved by its component tests",
];

// value: the parts the fleet gateway (lot UI-2) does not serve yet, so the tab draws their empty state on the fixture
// value: too: Usage's "What uses it" and "Its history", Network's sign-in line and its ports. Each later part moves by
// value: their height. Still false until a gateway read serves these bodies; every other part stays measured.
const UNSERVED =
    'the fleet gateway serves no read for this body yet (what uses it, its history, the sign-in line, the ports), so the tab draws its empty state with its command on every source; still false until lot UI-2 serves the read';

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
        decided: [ALONE, ...BODY_DECIDED[id]],
        demo: `/machine/development-linux/${id}`,
        id: `tab-${id}`,
        lot: 'extensions',
        parts: TAB_PARTS,
        route: `?alone#/machine/development-linux/${id}`,
        widths: [1440, 390],
    })),
];
