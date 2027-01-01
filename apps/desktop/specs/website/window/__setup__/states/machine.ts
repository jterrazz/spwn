import type { Part, State } from '../state.ts';

// value: a machine's page, each part drawn by the same selector on both sides: the header, the tab bar, the operation
// value: card, then the Overview tab's needs, widgets and allocation.
const PARTS: readonly Part[] = [
    ['tile', '.mh .htile', '.mh .htile'],
    ['title', '.mh h1', '.mh h1'],
    ['state', '.mh .nm .st', '.mh .nm .st'],
    ['fact', '.mh .facts > *', '.mh .facts > *'],
    ['away', '.mh .away2', '.mh .away2'],
    ['verb', '.mh .acts .btn', '.mh .acts .btn'],
    ['bar', '.sp-tabs', '.sp-tabs'],
    ['tab', '.sp-tabs [role=tab]', '.sp-tabs [role=tab]'],
    ['divider', '.sp-tabs .sp-divider', '.sp-tabs .sp-divider'],
    ['label', '.sp-tabs .sp-tab .tl', '.sp-tabs .sp-tab .tl'],
    ['selected', '.sp-tabs [aria-selected=true]', '.sp-tabs [aria-selected=true]'],
    ['operation', '.in > .op', '.in > .op, .in > .held > .op'],
    ['need', '.sx .row.need', '.sx .row.need'],
    ['widget', '.sp-instruments .sp-meter', '.sp-instruments .sp-meter'],
    ['figure', '.sp-meter-title b', '.sp-meter-title b'],
    ['spark', '.sp-meter .sp-plot', '.sp-meter .sp-plot'],
    ['share', '.sp-storage .sp-stripe', '.sp-storage .sp-stripe'],
    ['allocation', '.sp-allocation', '.sp-allocation'],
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
