import type { Part, State } from '../state.ts';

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
    ['spark', '.tbl.fleet .spark.sm', '.tbl.fleet .spark.sm'],
    ['meter', '.tbl.fleet .bm', '.tbl.fleet .bm'],
    ['phone', '.tbl.fleet td.pm .pmt', '.tbl.fleet td.pm .pmt'],
];

// value: the checks give a route one budget at both widths, the smallest its states name: Machines carries its phone's,
// value: 90, the budget UI-SPEC gives it at 390; at 1440 it holds 60 (the lot's proof).
export const STATES: readonly State[] = [
    {
        budget: 90,
        decided: [],
        demo: '/machines',
        id: 'all',
        lot: 'machines',
        parts: PARTS,
        route: '#/machines',
        widths: [1440, 390],
    },
    {
        budget: 90,
        decided: [],
        demo: '/machines?checks=fail',
        id: 'failing',
        lot: 'machines',
        parts: PARTS,
        route: '#/machines?checks=fail',
        widths: [1440, 390],
    },
    {
        budget: 90,
        decided: [],
        demo: '/machines?host=mac-mini',
        id: 'device',
        lot: 'machines',
        parts: PARTS,
        route: '#/machines?host=mac-mini',
        widths: [1440, 390],
    },
];
