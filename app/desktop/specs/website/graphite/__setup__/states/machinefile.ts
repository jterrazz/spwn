import type { Decided, Part, State } from '../state.ts';

// value: the Machinefile tab's body, each part drawn by the same selector on both sides: the ring line, the areas, the
// value: setting rows and their cells, the folds, the hand-installed programs and the technical detail.
const PARTS: readonly Part[] = [
    ['line', '.mfline', '.mfline'],
    ['facts', '.mfline .tt', '.mfline .tt'],
    ['ring', '.mfline .ring', '.mfline .ring'],
    ['line-verb', '.mfline .acts .btn', '.mfline .acts .btn'],
    ['area', '.in > .sx', '.in > .sx'],
    ['area-head', '.in > .sx .sxh', '.in > .sx .sxh'],
    ['area-block', '.in > .sx .blk', '.in > .sx .blk'],
    ['row', '.srow', '.srow'],
    ['name', '.srow .sn', '.srow .sn'],
    ['value', '.srow .sv', '.srow .sv'],
    ['origin', '.srow .og', '.srow .og'],
    ['check', '.srow .ck', '.srow .ck'],
    ['verb', '.srow .sverb', '.srow .sverb'],
    ['choice', '.srow .seg', '.srow .seg'],
    ['fold', '.later.fold', '.later.fold'],
    ['extra', '.extra', '.extra'],
    ['detail', '.sdet', '.sdet'],
    ['disclose', '.disc', '.disc'],
    ['code', 'pre.code', 'pre.code'],
];

// value: the tab is drawn inside lot UI-7's machine page; every part of its body matches the demo's to 0.01 px, and the
// value: frame's words differ by the style sheets the built page carries inside it and the header's words, UI-7's.
const PAGE: Decided = [
    'text',
    "the built frame's words also carry the style sheets of the machine page and of the tab, and the machine header's words are lot UI-7's; the tab's own words are proved by its component tests",
];

const state = (id: string, machine: string, press?: readonly string[]): State => ({
    budget: 90,
    decided: [PAGE],
    demo: `/machine/${machine}/machinefile`,
    id,
    lot: 'machinefile',
    parts: PARTS,
    ...(press === undefined ? {} : { press }),
    route: `#/machine/${machine}/machinefile`,
    widths: [1440, 390],
});

// invariant: the states that press come first on their route: the checks take the last state of a route, unpressed.
export const STATES: readonly State[] = [
    state('mac-mini-unfolded', 'mac-mini', ['4 pass', 'Free disk']),
    state('mac-mini-technical', 'mac-mini', ['Show the technical detail']),
    state('mac-mini', 'mac-mini'),
    state('development-macos', 'development-macos'),
];
