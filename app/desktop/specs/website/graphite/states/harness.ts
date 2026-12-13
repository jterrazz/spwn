import type { State } from '../__setup__/state.ts';

// value: the harness measured against itself: the self-test page of `__setup__/graphite.ts`, recorded from the built
// value: page, at both widths. It holds while the harness draws, records and compares; UI-3 replaces the page.
export const STATES: readonly State[] = [
    {
        budget: 40,
        decided: [],
        demo: '',
        id: 'self',
        lot: 'harness',
        parts: [
            ['row', '.side .row', '.side .row'],
            ['title', '.pg h1', '.pg h1'],
            ['card', '.pgrid .pcard', '.pgrid .pcard'],
            ['probe', '.probe', '.probe'],
        ],
        route: '',
        source: 'built',
        widths: [1440, 390],
    },
];
