import type { Part, State } from '../state.ts';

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
    'servers',
] as const;

export const STATES: readonly State[] = [
    {
        source: 'built',
        decided: [],
        demo: '/extensions',
        id: 'extensions',
        lot: 'extensions',
        parts: PAGE_PARTS,
        route: '#/extensions',
        widths: [1440, 390],
    },
    ...IDS.map((id): State => ({
        source: 'built',
        decided: [],
        demo: `/extensions/${id}`,
        id: `extension-${id}`,
        lot: 'extensions',
        parts: PAGE_PARTS,
        route: `#/extensions/${id}`,
        widths: id === 'network' ? [1440, 390] : [1440],
    })),
    ...TABS.map((id): State => ({
        source: 'built',
        decided: [],
        demo: `/machine/development-linux/${id}`,
        id: `tab-${id}`,
        lot: 'extensions',
        parts: TAB_PARTS,
        route: `#/machine/development-linux/${id}`,
        widths: [1440, 390],
    })),
];
