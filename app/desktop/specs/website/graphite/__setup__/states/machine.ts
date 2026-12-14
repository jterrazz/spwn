import type { Decided, Part, State } from '../state.ts';

// value: a machine's page, each part drawn by the same selector on both sides: the header, the tab bar, the operation
// value: card, then the Overview tab's needs, widgets and history.
const PARTS: readonly Part[] = [
    ['tile', '.mh .htile', '.mh .htile'],
    ['title', '.mh h1', '.mh h1'],
    ['state', '.mh .nm .st', '.mh .nm .st'],
    ['fact', '.mh .facts > *', '.mh .facts > *'],
    ['away', '.mh .away2', '.mh .away2'],
    ['verb', '.mh .acts .btn', '.mh .acts .btn'],
    ['bar', '.tabwrap', '.tabwrap'],
    ['tab', '.tabs [role=tab]', '.tabs [role=tab]'],
    ['divider', '.tabs .tdiv', '.tabs .tdiv'],
    ['arrow', '.tabwrap .tarr', '.tabwrap .tarr'],
    ['underline', '.tabs .uline', '.tabs .uline'],
    ['operation', '.in > .op', '.in > .op'],
    ['need', '.sx .row.need', '.sx .row.need'],
    ['widget', '.wgrid .wg', '.wgrid .wg'],
    ['figure', '.wg .fig', '.wg .fig'],
    ['spark', '.wg .spark', '.wg .spark'],
    ['share', '.wg .share', '.wg .share'],
    ['history', '.sx .hl, .sx .day', '.sx .hl, .sx .day'],
];

// value: the extension tabs the demo draws after the core ones (Overview, Machinefile, and a device's Machines, lots
// value: UI-8 and UI-6, merged); until lot UI-9 lands the bar holds the core tabs alone, so each is missing from it.
const MACHINE_TABS = ['passwords', 'accounts', 'usage', 'storage', 'network', 'backups', 'servers'];
const DEVICE_TABS = [
    'passwords',
    'accounts',
    'usage',
    'storage',
    'network',
    'awake',
    'virtual',
    'backups',
    'servers',
];

// invariant: every tab lot UI-9 registers is a decided difference by its number, after the `core` tabs drawn; the
// invariant: divider and the arrows exist only once extension tabs are there, so they are decided with UI-9.
function unmerged(tabs: readonly string[], core: number): readonly Decided[] {
    return [
        ...tabs.map((tab, at): Decided => [
            `tab${String(at + core + 1).padStart(2, '0')}`,
            `the ${tab} tab is registered by lot UI-9 (the ${tab} extension tab), not merged into this lot's base; the bar draws only the tabs of the registry`,
        ]),
        [
            'divider',
            'the divider stands before the first extension tab, and no extension tab is registered until lot UI-9 merges',
        ],
        [
            'arrow',
            'an arrow and the phone fade show only when tabs overflow the bar, which the bar of the core tabs alone never does until lot UI-9 registers its tabs',
        ],
    ];
}

// value: what differs in the words, and only that: the labels of the tabs not registered yet, Its history (UI-SPEC
// value: §3 lists it on the Overview, which demo v9 does not draw), and the time and size of the last backup, which no
// value: read serves (drawn as a dash).
const WORDS: Decided = [
    'text',
    "the labels of the extension tabs lot UI-9 registers are missing; the Overview adds Its history (UI-SPEC §3 'A machine', Overview: three lines and All in Journal; demo v9 draws none, so the reference holds no history and the part `history` is built only); the Last backup widget says a dash for its time and size, which no fleet read serves (UI-2 merge note: lastBackup is not a read)",
];

// value: the Graphite Tabs (lot UI-1, ui/components tabs.tsx) place the underline once, when the open tab changes: on a
// value: first draw that is before the Geist face has loaded, so the line keeps the width of the fallback face's tab
// value: (61 px for Overview, against 57 px once the face is in). The tab itself measures the same as the demo's.
const UNDERLINE: Decided = [
    'underline',
    "the Graphite Tabs (UI-1's tabs.tsx) place the underline only when the open tab changes, which on a first draw is before the Geist face has loaded: the line keeps the fallback face's width (61 px for Overview, the demo's 57 px). Every tab measures as the demo's; the fix is ui/components' to re-place the line once the fonts are ready",
];

const HISTORY: Decided = [
    'history',
    "Its history is UI-SPEC §3's and demo v9 draws none on the Overview: it sits below the widget grid, so no other part moves",
];

export const STATES: readonly State[] = [
    {
        decided: [...unmerged(MACHINE_TABS, 2), WORDS, HISTORY, UNDERLINE],
        demo: '/machine/development-linux/overview',
        id: 'linux',
        lot: 'machine',
        parts: PARTS,
        route: '#/machine/development-linux/overview',
        widths: [1440, 390],
    },
    {
        decided: [...unmerged(DEVICE_TABS, 3), WORDS, HISTORY, UNDERLINE],
        demo: '/machine/mac-mini/overview',
        id: 'device',
        lot: 'machine',
        parts: PARTS,
        route: '#/machine/mac-mini/overview',
        widths: [1440, 390],
    },
    {
        decided: [...unmerged(DEVICE_TABS, 3), WORDS, HISTORY, UNDERLINE],
        demo: '/machine/mac-mini-old/overview',
        id: 'unreachable',
        lot: 'machine',
        parts: PARTS,
        route: '#/machine/mac-mini-old/overview',
        widths: [1440, 390],
    },
];
