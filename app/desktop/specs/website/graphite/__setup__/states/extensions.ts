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

// value: the two parts of the Usage tab no read of the fleet serves: "What uses it", the programs that keep a machine
// value: busy, which activity.show does not answer, and "Its history", which the tab does not draw from the journal.
// value: Each later part moves by their height. Still false until a read serves the programs; every other part of
// value: every tab is measured.
const UNSERVED =
    'no read of the fleet serves what uses a machine (activity.show answers its samples, not its programs), and the tab draws no history, so the Usage tab ends after its two charts; still false until a read serves them';

// value: the words of the Usage tab differ by those two sections, and only those.
const WORDS: Decided = [
    'text',
    "the Usage tab says neither what uses the machine nor its history, which no read of the fleet serves; the demo's words for both are missing",
];

const USAGE_DECIDED: readonly Decided[] = [
    WORDS,
    ['section03', UNSERVED],
    ['section04', UNSERVED],
    ['section05', UNSERVED],
    ['origin01', UNSERVED],
];

// value: the tabs measured inside a machine's page, each on development-linux: the ones whose body a read of the fleet
// value: serves.
const TABS = ['usage', 'network', 'storage', 'accounts', 'passwords'] as const;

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
    ...TABS.map((id): State => ({
        decided: id === 'usage' ? USAGE_DECIDED : [],
        demo: `/machine/development-linux/${id}`,
        id: `tab-${id}`,
        lot: 'extensions',
        parts: TAB_PARTS,
        route: `#/machine/development-linux/${id}`,
        widths: [1440, 390],
    })),
];
