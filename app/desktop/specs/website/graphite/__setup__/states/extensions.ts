import type { Part, State } from '../state.ts';

// value: the Extensions page, each part drawn by the same selector on both sides.
const PAGE_PARTS: readonly Part[] = [
    ['head', '.ph', '.ph'],
    ['card', '.egrid .ecard', '.egrid .ecard'],
    ['detail', '#ext-detail', '#ext-detail'],
    ['level', '.tree .trow', '.tree .trow'],
    ['change', '.tree .trow .btn', '.tree .trow .btn'],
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
];
