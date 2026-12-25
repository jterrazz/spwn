import type { Part, State } from '../state.ts';

// value: the small chart of a row, drawn from the usage, which is answered after the machines.
const CHART = '.tbl.fleet .spark.sm';

// value: the parts of Machines (F5 C), each drawn by the same selector on both sides, since the page emits the demo's
// value: class structure: the head, the filter bar, the cards, their heads and rows, and each cell of a row.
const PARTS: readonly Part[] = [
    ['title', '.in .ph h1', '.in .ph h1'],
    ['head', '.in .ph', '.in .ph'],
    ['spawn', '.in .ph .btn.pri', '.in .ph .btn.pri'],
    ['filters', '.in .fbar', '.in .fbar'],
    ['search', '.fbar .fsearch', '.fbar .fsearch'],
    ['choice', '.fbar .fsel', '.fbar .fsel'],
    ['clear', '.fbar .btn', '.fbar .btn'],
    ['card', '.grps .blk.grp', '.grps .blk.grp'],
    ['heads', '.tbl.fleet th', '.tbl.fleet th'],
    ['row', '.tbl.fleet tbody tr', '.tbl.fleet tbody tr'],
    ['box', '.tbl.fleet .cbx', '.tbl.fleet .cbx'],
    ['name', '.tbl.fleet td.name .nbtn', '.tbl.fleet td.name .nbtn'],
    ['state', '.tbl.fleet td.stc .st', '.tbl.fleet td.stc .st'],
    ['checks', '.tbl.fleet td.hc', '.tbl.fleet td.hc'],
    ['fraction', '.tbl.fleet td.hc .hfrac', '.tbl.fleet td.hc .hfrac'],
    ['load', '.tbl.fleet td.ldc .load', '.tbl.fleet td.ldc .load'],
    ['spark', CHART, CHART],
    ['meter', '.tbl.fleet .bm', '.tbl.fleet .bm'],
    ['phone', '.tbl.fleet td.pm .pmt', '.tbl.fleet td.pm .pmt'],
];

// value: a running machine says its state in a word beside its dot, where the demo draws the dot alone.
const WORDED: State['decided'] = [
    ['state', 'each machine says its state in a word: a lone dot beside a word answered nothing'],
];

// value: the words Machines may show: 60 at 1440 and 90 on a phone.
const BUDGET = { 390: 90, 1440: 60 } as const;

// value: a device's Machines tab draws its machines as the page draws a card: the same table, under the tab bar.
const TAB_PARTS: readonly Part[] = [
    ['section', '.in .sx', '.in .sx'],
    ['spawn', '.in .sx .btn', '.in .sx .btn'],
    ...PARTS.filter(
        ([name]) =>
            !['title', 'head', 'spawn', 'filters', 'search', 'choice', 'clear', 'card'].includes(
                name,
            ),
    ),
];

export const STATES: readonly State[] = [
    {
        awaits: CHART,
        budget: BUDGET,
        decided: WORDED,
        demo: '/machines',
        id: 'all',
        source: 'built',
        lot: 'machines',
        parts: PARTS,
        route: '#/machines',
        widths: [1440, 390],
    },
    {
        awaits: CHART,
        budget: BUDGET,
        decided: WORDED,
        demo: '/machines?checks=fail',
        id: 'failing',
        source: 'built',
        lot: 'machines',
        parts: PARTS,
        route: '#/machines?checks=fail',
        widths: [1440, 390],
    },
    {
        awaits: CHART,
        budget: BUDGET,
        decided: WORDED,
        demo: '/machines?host=mac-mini',
        id: 'device',
        source: 'built',
        lot: 'machines',
        parts: PARTS,
        route: '#/machines?host=mac-mini',
        widths: [1440, 390],
    },
    {
        awaits: CHART,
        decided: WORDED,
        demo: '/machine/mac-mini/machines',
        id: 'device-tab',
        source: 'built',
        lot: 'machines',
        parts: TAB_PARTS,
        route: '#/machine/mac-mini/machines',
        widths: [1440, 390],
    },
];
