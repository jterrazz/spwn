import type { Decided, Part, State } from '../state.ts';

// value: the page head and its title, the same selector on both sides, since each page emits the demo's class structure.
const HEAD: readonly Part[] = [
    ['head', '.ph', '.ph'],
    ['title', '.ph h1', '.ph h1'],
];

const JOURNAL: readonly Part[] = [
    ...HEAD,
    ['bar', '.fbar', '.fbar'],
    ['filter', '.fbar .fsel', '.fbar .fsel'],
    ['chip', '.fbar .chip', '.fbar .chip'],
    ['block', '.blk', '.blk'],
    ['day', '.blk .day', '.blk .day'],
    ['line', '.blk .hl', '.blk .hl'],
    ['time', '.hl time', '.hl time'],
    ['who', '.hl .who', '.hl .who'],
    ['what', '.hl .what', '.hl .what'],
    ['duration', '.hl .du', '.hl .du'],
    ['machine', '.hl .nbtn', '.hl .nbtn'],
];

const DEVICES: readonly Part[] = [
    ...HEAD,
    ['add', '.ph .btn', '.ph .btn'],
    ['section', '.sx', '.sx'],
    ['table', '.tbl', '.tbl'],
    ['column', '.tbl th', '.tbl th'],
    ['row', '.tbl tbody tr', '.tbl tbody tr'],
    ['name', '.tbl .nbtn', '.tbl .nbtn'],
    ['state', '.tbl .stc', '.tbl .stc'],
    ['count', '.tbl .num', '.tbl .num'],
    ['version', '.tbl td.mono', '.tbl td.mono'],
];

const SETTINGS: readonly Part[] = [
    ...HEAD,
    ['section', '.sx', '.sx'],
    ['row', '.setrow', '.setrow'],
    ['switch', '.setrow .swt', '.setrow .swt'],
    ['permission', '.setrow .st', '.setrow .st'],
    ['version', '.setrow .mono', '.setrow .mono'],
];

// value: the Version row of Settings says "Up to date" in the demo; whether the app is up to date is no read of the
// value: engine, so the row says the engine's own word, "Engine ready", beside its version.
const VERSION_WORD: Decided = [
    'text',
    'the Version row says the engine\'s own word, "Engine ready", where the demo says "Up to date": no engine call says whether the app is up to date, and the row never claims it',
];

export const STATES: readonly State[] = [
    {
        decided: [],
        demo: '/journal',
        id: 'journal',
        source: 'built',
        lot: 'housekeeping',
        parts: JOURNAL,
        route: '#/journal',
        widths: [1440, 390],
    },
    {
        decided: [],
        demo: '/journal?night=1',
        id: 'journal-night',
        source: 'built',
        lot: 'housekeeping',
        parts: JOURNAL,
        route: '#/journal?night=1',
        widths: [1440, 390],
    },
    {
        decided: [],
        demo: '/devices',
        id: 'devices',
        lot: 'housekeeping',
        parts: DEVICES,
        route: '#/devices',
        widths: [1440, 390],
    },
    {
        decided: [VERSION_WORD],
        demo: '/settings',
        id: 'settings',
        lot: 'housekeeping',
        parts: SETTINGS,
        route: '#/settings',
        widths: [1440, 390],
    },
];
