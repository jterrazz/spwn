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

const UNMERGED =
    'drawn inside the machine page of lot UI-7 (G/pages/machine), which is not merged: until it lands the route says "Not built yet", and the tab body is proved by its component tests (tabs/extensions/__tests__/extension.test.tsx)';

// value: every part of a tab state waits on lot UI-7's page, which shows the tab bar and mounts the tab.
const TAB_DECIDED: readonly Decided[] = [
    ['section', UNMERGED],
    ['chart', UNMERGED],
    ['span', UNMERGED],
    ['origin', UNMERGED],
    ['text', UNMERGED],
];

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
        decided: TAB_DECIDED,
        demo: `/machine/development-linux/${id}`,
        id: `tab-${id}`,
        lot: 'extensions',
        parts: TAB_PARTS,
        route: `#/machine/development-linux/${id}`,
        widths: [1440, 390],
    })),
];
