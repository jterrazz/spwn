import type { Part, State } from '../state.ts';

// value: the Machinefile tab's body, each part drawn by the same selector on both sides: the ring line, the areas, the
// value: setting rows and their cells, the folds, the hand-installed programs and the technical detail; then the whole
// value: body under the header and the tab bar, whose words are compared too. The page of a guest is held in one more
// value: element, inert while its list is asked; the reference is recorded from that page, by the same selectors.
const PARTS: readonly Part[] = [
    ['line', '.mfline', '.mfline'],
    ['facts', '.mfline .tt', '.mfline .tt'],
    ['ring', '.mfline .ring', '.mfline .ring'],
    ['line-verb', '.mfline .acts .btn', '.mfline .acts .btn'],
    ['area', '.in > .sx, .in > .held > .sx', '.in > .sx, .in > .held > .sx'],
    [
        'area-head',
        '.in > .sx .sxh, .in > .held > .sx .sxh',
        '.in > .sx .sxh, .in > .held > .sx .sxh',
    ],
    [
        'area-block',
        '.in > .sx .blk, .in > .held > .sx .blk',
        '.in > .sx .blk, .in > .held > .sx .blk',
    ],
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
    [
        'body',
        '.in > :not(.headwrap, .held, style), .in > .held > :not(.headwrap, style)',
        '.in > :not(.headwrap, .held, style), .in > .held > :not(.headwrap, style)',
        'words',
    ],
];

// invariant: the tab is drawn inside lot UI-7's machine page with every tab registered, so nothing is decided: the
// invariant: frame's words and every part, its body's words too, are the demo's.
const state = (id: string, machine: string, press?: readonly string[]): State => ({
    budget: 90,
    source: 'built',
    decided: [],
    demo: `/machine/${machine}/machinefile`,
    id,
    lot: 'machinefile',
    parts: PARTS,
    ...(press === undefined ? {} : { press }),
    route: `#/machine/${machine}/machinefile`,
    widths: [1440, 390],
});

// value: a plugin whose file a person deleted or changed, its row unfolded, on a system that prefers dark, then light. Their
// ids are short: vitest cuts a title past forty letters, and the check that every reference was measured reads it.
function byHand(made: 'changed' | 'gone'): readonly State[] {
    const drawn = state(`hand-${made}`, 'mac-mini', ['hushlogin']);
    const dark = { ...drawn, route: `?handmade=${made}${drawn.route}` };
    return [dark, { ...dark, id: `${dark.id}-light`, scheme: 'light' }];
}

// invariant: the states that press come first on their route: the checks take the last state of a route, unpressed.
export const STATES: readonly State[] = [
    ...byHand('gone'),
    ...byHand('changed'),
    state('mac-mini-unfolded', 'mac-mini', ['4 in order', 'Free disk']),
    state('mac-mini-technical', 'mac-mini', ['Show the technical detail']),
    state('mac-mini', 'mac-mini'),
    state('domekitchen-macos', 'domekitchen-macos'),
];
