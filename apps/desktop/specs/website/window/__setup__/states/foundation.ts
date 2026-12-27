import type { State } from '../state.ts';

// value: the specimen of the components of the design system (`?foundation`), recorded from the built page, at both widths: a
// value: component that moves, grows or changes its words turns it red until its reference is recorded again.
export const STATES: readonly State[] = [
    {
        decided: [],
        demo: '',
        id: 'specimen',
        lot: 'foundation',
        parts: [
            ['title', 'h1', 'h1'],
            ['head', '.ph', '.ph'],
            ['row', '.row', '.row'],
            ['button', '.btn', '.btn'],
            ['dot', '.dot', '.dot'],
            ['health', '.htile', '.htile'],
            ['meter', '.meter', '.meter'],
            ['share', '.share', '.share'],
            ['chart', '.chart', '.chart'],
            ['tabs', '.tabs', '.tabs'],
            ['tag', '.tag', '.tag'],
            ['ring', '.ring', '.ring'],
            ['toast', '.toast', '.toast'],
        ],
        route: '?foundation',
        source: 'built',
        widths: [1440, 390],
    },
];
