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

// value: what differs in the words, and only that: Its history (UI-SPEC §3 lists it on the Overview, which demo v9 does
// value: not draw), and the time and size of the last backup, which no read serves (drawn as a dash).
const WORDS: Decided = [
    'text',
    "the Overview adds Its history (UI-SPEC §3 'A machine', Overview: three lines and All in Journal; demo v9 draws none, so the reference holds no history and the part `history` is built only); the Last backup widget says a dash for its time and size, which no fleet read serves (UI-2 merge note: lastBackup is not a read)",
];

// value: decided on the one machine whose journal holds lines: a machine with none draws no history, as the demo.
const HISTORY: Decided = [
    'history',
    "Its history is UI-SPEC §3's and demo v9 draws none on the Overview: it sits below the widget grid, so no other part moves",
];

export const STATES: readonly State[] = [
    {
        decided: [WORDS, HISTORY],
        demo: '/machine/development-linux/overview',
        id: 'linux',
        lot: 'machine',
        parts: PARTS,
        route: '#/machine/development-linux/overview',
        widths: [1440, 390],
    },
    {
        decided: [WORDS],
        demo: '/machine/mac-mini/overview',
        id: 'device',
        lot: 'machine',
        parts: PARTS,
        route: '#/machine/mac-mini/overview',
        widths: [1440, 390],
    },
    {
        decided: [WORDS],
        demo: '/machine/mac-mini-old/overview',
        id: 'unreachable',
        lot: 'machine',
        parts: PARTS,
        route: '#/machine/mac-mini-old/overview',
        widths: [1440, 390],
    },
];
