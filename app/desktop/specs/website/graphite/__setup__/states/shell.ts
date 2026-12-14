import type { Part, State } from '../state.ts';

// value: the frame of the window, the page column left out: each part is drawn by the same selector on both sides,
// value: since the shell emits the demo's class structure.
const FRAME_PARTS: readonly Part[] = [
    ['lights', '.nav .lights', '.nav .lights'],
    ['space', '.sg [data-sp]', '.sg [data-sp]'],
    ['thumb', '.sg .thumb', '.sg .thumb'],
    ['page-row', '.nl > div:first-child .ni', '.nl > div:first-child .ni'],
    ['badge', '.nl .nb', '.nl .nb'],
    ['device', '.nl .nh .ni', '.nl .nh .ni'],
    ['fold', '.nl .nh .fold', '.nl .nh .fold'],
    ['machine', '.nl .ni.child', '.nl .ni.child'],
    ['machine-dot', '.nl .ni.child .dot', '.nl .ni.child .dot'],
    ['engine', '.nfoot .eng', '.nfoot .eng'],
    ['ghost', '.nfoot .gw', '.nfoot .gw'],
    ['setup', '.nfoot .ib', '.nfoot .ib'],
    ['top', '.top', '.top'],
    ['menu', '.top .navt', '.top .navt'],
    ['back', '.top [data-do=back]', '.top [data-do=back]'],
    ['forward', '.top [data-do=fwd]', '.top [data-do=fwd]'],
    ['crumbs', '.top .crumbs', '.top .crumbs'],
    ['find', '.top .find', '.top .find'],
];

// value: the drawer of a phone, opened by the menu: the sidebar over the page, its rows and its engine line.
const DRAWER_PARTS: readonly Part[] = [
    ['drawer', '.nav', '.nav'],
    ['page-row', '.nl > div:first-child .ni', '.nl > div:first-child .ni'],
    ['device', '.nl .nh .ni', '.nl .nh .ni'],
    ['machine', '.nl .ni.child', '.nl .ni.child'],
    ['engine', '.nfoot .eng', '.nfoot .eng'],
    ['scrim', '.scrim', '.scrim'],
];

// value: the frame's text holds the page column's, which later lots draw; until they land the shell says "Not built yet"
// value: in its place, so the text differs by the page alone: frame.spec proves every word before the page column.
const PAGE_UNBUILT = [
    'text',
    "the page column alone: it is drawn by the page lots (UI-5 for the Command post, UI-6 for Machines, UI-7 for a machine) and until each lands the shell draws \"Not built yet\" in its place; frame.spec proves the frame's words, everything up to the top bar's ⌘K, equal to the demo's",
] as const;

// invariant: the drawer is listed before the Command post on the same route: the checks take one state per route, the
// invariant: last listed, and run it at both widths, where the menu it presses is hidden at 1440.
export const STATES: readonly State[] = [
    {
        decided: [PAGE_UNBUILT],
        demo: '/overview',
        id: 'drawer',
        lot: 'shell',
        parts: DRAWER_PARTS,
        press: ['Open the menu'],
        route: '#/overview',
        widths: [390],
    },
    {
        decided: [PAGE_UNBUILT],
        demo: '/overview',
        id: 'overview',
        lot: 'shell',
        parts: FRAME_PARTS,
        route: '#/overview',
        widths: [1440, 390],
    },
    {
        decided: [PAGE_UNBUILT],
        demo: '/machine/development-linux/overview',
        id: 'machine',
        lot: 'shell',
        parts: FRAME_PARTS,
        route: '#/machine/development-linux/overview',
        widths: [1440, 390],
    },
];
