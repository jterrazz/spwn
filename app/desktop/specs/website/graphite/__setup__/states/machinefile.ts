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

// value: until the machine page lands (lot UI-7), the tab is drawn alone (`?alone`) under a stand-in as tall as the
// value: demo's header and tab bar, so the frame says the header's and the tab bar's words on the demo alone.
const ALONE: Decided = [
    'text',
    "the machine's header and its tab bar are lot UI-7's: until it lands the tab is drawn alone under a stand-in of their height, so the frame's words differ by theirs alone; the tab's own words are proved by its component tests",
];

const state = (id: string, machine: string, press?: readonly string[]): State => ({
    budget: 90,
    decided: [ALONE],
    demo: `/machine/${machine}/machinefile`,
    id,
    lot: 'machinefile',
    parts: PARTS,
    ...(press === undefined ? {} : { press }),
    route: `?alone#/machine/${machine}/machinefile`,
    widths: [1440, 390],
});

// invariant: the states that press come first on their route: the checks take the last state of a route, unpressed.
export const STATES: readonly State[] = [
    state('mac-mini-unfolded', 'mac-mini', ['4 pass', 'Free disk']),
    state('mac-mini-technical', 'mac-mini', ['Show the technical detail']),
    state('mac-mini', 'mac-mini'),
    state('development-macos', 'development-macos'),
];
