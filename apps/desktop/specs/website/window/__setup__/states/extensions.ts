import type { Part, State } from '../state.ts';

// value: the Extensions page, each part drawn by the same selector on both sides.
const PAGE_PARTS: readonly Part[] = [
    ['head', '.ph', '.ph'],
    ['card', '[role=tab].sp-tab', '[role=tab].sp-tab'],
    ['detail', '#ext-detail', '#ext-detail'],
];

// value: an extension's tab inside the machine's page: its sections, the usage chart and its spans, why it is
// value: on.
const TAB_PARTS: readonly Part[] = [
    ['section', '.in .sx', '.in .sx'],
    ['chart', '.chart .bars', '.chart .bars'],
    ['span', '.sx .seg button', '.sx .seg button'],
    ['origin', '.sx .origin', '.sx .origin'],
];

// value: the tabs measured inside a machine's page, each on domekitchen-linux: the ones whose body a read of the fleet
// value: serves.
const TABS = ['usage', 'network', 'storage', 'accounts'] as const;

const IDS = ['accounts', 'usage', 'storage', 'network', 'awake', 'servers'] as const;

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
        // invariant: the Mac's disk arrives before its images, which move their share out of Everything else.
        ...(id === 'storage'
            ? { awaits: '#ext-detail .legend span:has-text("System images")' }
            : {}),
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
        // invariant: the body of a tab arrives after the machine's identity: Activity its history, any other its origin.
        awaits: id === 'usage' ? '.chart .bars' : '.sx .origin',
        source: 'built',
        decided: [],
        demo: `/machine/domekitchen-linux/${id}`,
        id: `tab-${id}`,
        lot: 'extensions',
        parts: TAB_PARTS,
        route: `#/machine/domekitchen-linux/${id}`,
        widths: [1440, 390],
    })),
];
