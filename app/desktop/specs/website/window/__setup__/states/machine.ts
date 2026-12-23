import type { Part, State } from '../state.ts';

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
    ['operation', '.in > .op', '.in > .op, .in > .held > .op'],
    ['need', '.sx .row.need', '.sx .row.need'],
    ['widget', '.wgrid .wg', '.wgrid .wg'],
    ['figure', '.wg .fig', '.wg .fig'],
    ['spark', '.wg .spark', '.wg .spark'],
    ['share', '.wg .share', '.wg .share'],
    ['history', '.sx .hl, .sx .day', '.sx .hl, .sx .day'],
];

export const STATES: readonly State[] = [
    {
        source: 'built',
        decided: [],
        demo: '/machine/domekitchen-linux/overview',
        id: 'linux',
        lot: 'machine',
        parts: PARTS,
        route: '#/machine/domekitchen-linux/overview',
        widths: [1440, 390],
    },
    {
        source: 'built',
        decided: [],
        demo: '/machine/mac-mini/overview',
        id: 'device',
        lot: 'machine',
        parts: PARTS,
        route: '#/machine/mac-mini/overview',
        widths: [1440, 390],
    },
    {
        source: 'built',
        decided: [],
        demo: '/machine/mac-mini-old/overview',
        id: 'unreachable',
        lot: 'machine',
        parts: PARTS,
        route: '#/machine/mac-mini-old/overview',
        widths: [1440, 390],
    },
];
