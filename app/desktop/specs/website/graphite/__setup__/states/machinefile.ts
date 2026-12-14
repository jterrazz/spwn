import type { Decided, Part, State } from '../state.ts';

// value: the Machinefile tab's body, each part drawn by the same selector on both sides: the ring line, the areas, the
// value: setting rows and their cells, the folds, the hand-installed programs and the technical detail; then the whole
// value: body under the header and the tab bar, whose words are compared too.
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
    ['body', '.in > :not(.headwrap, style)', '.in > :not(.headwrap, style)', 'words'],
];

// value: the tab is drawn inside lot UI-7's machine page, and its body (`body`, everything under the header and the
// value: tab bar) says the demo's words exactly; the frame's words differ only by the labels of the tabs that lots not
// value: yet merged register: an extension's (UI-9) on every place, and a device's Machines (UI-6).
const MACHINE_WORDS: Decided = [
    'text',
    'the tab bar lacks the labels of the extension tabs (Passwords, Accounts, Usage, Storage, Network, Backups, Servers), registered by lot UI-9, not merged; every word under the bar is compared exactly as the part `body`',
];
const DEVICE_WORDS: Decided = [
    'text',
    "the tab bar lacks the label of a device's Machines tab, registered by lot UI-6, and of the extension tabs (Passwords, Accounts, Usage, Storage, Network, Keep awake, Virtualization, Backups, Servers), registered by lot UI-9, neither merged; every word under the bar is compared exactly as the part `body`",
];

const state = (id: string, machine: string, press?: readonly string[]): State => ({
    budget: 90,
    decided: [machine === 'mac-mini' ? DEVICE_WORDS : MACHINE_WORDS],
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
