import type { Part, State } from '../state.ts';

// value: the frame of the window, the page column left out: each part is drawn by the same selector on both sides,
// value: since the shell emits the demo's class structure.
const FRAME_PARTS: readonly Part[] = [
    ['lights', '.nav .lights', '.nav .lights'],
    ['page-row', '.sp-nav [data-nav]', '.sp-nav [data-nav]'],
    ['badge', '.sp-nav .nb', '.sp-nav .nb'],
    ['device', '.sp-nav .nh .ni', '.sp-nav .nh .ni'],
    ['fold', '.sp-nav .nh .fold', '.sp-nav .nh .fold'],
    ['machine', '.sp-nav .ni.child', '.sp-nav .ni.child'],
    ['machine-dot', '.sp-nav .ni.child .dot', '.sp-nav .ni.child .dot'],
    ['engine', '.nfoot .sp-engine', '.nfoot .sp-engine'],
    ['manage', '.sp-nav-head button', '.sp-nav-head button'],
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
    ['page-row', '.sp-nav [data-nav]', '.sp-nav [data-nav]'],
    ['device', '.sp-nav .nh .ni', '.sp-nav .nh .ni'],
    ['machine', '.sp-nav .ni.child', '.sp-nav .ni.child'],
    ['engine', '.nfoot .sp-engine', '.nfoot .sp-engine'],
    ['scrim', '.scrim', '.scrim'],
];

// invariant: the drawer is listed before the Command post on the same route: the checks take one state per route, the
// invariant: last listed, and run it at both widths, where the menu it presses is hidden at 1440.
export const STATES: readonly State[] = [
    {
        decided: [],
        source: 'built',
        demo: '/overview',
        id: 'drawer',
        lot: 'shell',
        parts: DRAWER_PARTS,
        press: ['Open the menu'],
        route: '#/overview',
        widths: [390],
    },
    {
        decided: [],
        source: 'built',
        demo: '/overview',
        id: 'overview',
        lot: 'shell',
        parts: FRAME_PARTS,
        route: '#/overview',
        widths: [1440, 390],
    },
    {
        decided: [],
        demo: '/machine/domekitchen-linux/overview',
        id: 'machine',
        source: 'built',
        lot: 'shell',
        parts: FRAME_PARTS,
        route: '#/machine/domekitchen-linux/overview',
        widths: [1440, 390],
    },
];
