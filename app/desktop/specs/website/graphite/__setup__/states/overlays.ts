import type { Counted, Part, State } from '../state.ts';

// value: the confirmation F7 A, drawn by the same selectors on both sides since the overlays emit the demo's classes.
const CONFIRM_PARTS: readonly Part[] = [
    ['sheet', '#ovl .sheet', '#ovl .sheet'],
    ['title', '#ovl .sheet h2', '#ovl .sheet h2'],
    ['diagram', '#ovl .dia', '#ovl .dia'],
    ['to', '#ovl .dia .dt', '#ovl .dia .dt'],
    ['bar', '#ovl .dbar', '#ovl .dbar'],
    ['share', '#ovl .dbar .share i', '#ovl .dbar .share i'],
    ['sentence', '#ovl #sh-d', '#ovl #sh-d'],
    ['consequence', '#ovl .conseq', '#ovl .conseq'],
    ['field', '#ovl .sheet .fld', '#ovl .sheet .fld'],
    ['command', '#ovl .cmdline', '#ovl .cmdline'],
    ['button', '#ovl .ft .btn', '#ovl .ft .btn'],
    ['keycap', '#ovl .kc', '#ovl .kc'],
];

// value: the spawn sheet F8 A: its two panes, the Machinefiles listed, the fields, the device's memory and the command.
const SPAWN_PARTS: readonly Part[] = [
    ['sheet', '#ovl .sheet', '#ovl .sheet'],
    ['title', '#ovl .sheader h2', '#ovl .sheader h2'],
    ['list', '#ovl .spw .lst', '#ovl .spw .lst'],
    ['caption', '#ovl .lst .lcap', '#ovl .lst .lcap'],
    ['entry', '#ovl .lst [role=option]', '#ovl .lst [role=option]'],
    ['detail', '#ovl .spw .det', '#ovl .spw .det'],
    ['field', '#ovl .det .fld', '#ovl .det .fld'],
    ['choice', '#ovl .det .seg button', '#ovl .det .seg button'],
    ['input', '#ovl .det input', '#ovl .det input'],
    ['share', '#ovl .det .share', '#ovl .det .share'],
    ['command', '#ovl .cmdline', '#ovl .cmdline'],
    ['button', '#ovl .ft .btn', '#ovl .ft .btn'],
];

// value: the palette ⌘K: its box, its field, its group heads, its rows and its keys.
const PALETTE_PARTS: readonly Part[] = [
    ['box', '#pal .palb', '#pal .palb'],
    ['input', '#pal input', '#pal input'],
    ['group', '#pal .pg2', '#pal .pg2'],
    ['row', '#pal .pi', '#pal .pi'],
    ['keys', '#pal .pf2 span', '#pal .pf2 span'],
];

// value: the v9 count of a confirmation's words: its title and its sentence, without the diagram, the consequences,
// value: the typed name and the command line.
const SAID: Counted = {
    inside: '#ovl .sheet .sbody',
    most: 20,
    skip: '.cmdline, .conseq, .fld, .dia',
};

const FIND = 'Find or do (⌘K)';

// value: the demo writes one act by hand into development-linux's rows, "Sign development-linux in to GitHub…"
// value: (overlays.js machineActs, `n==='development-linux'&&!S.signed`); the built palette lists a machine's acts from
// value: its state alone and offers that sign-in once, as the need it meets under "Needs you". So the rows after the
// value: machine's acts move up by one, and the sixteenth row is the next page, Rules.
const SIGN_IN: State['decided'] = [
    [
        'row11',
        'one act fewer above it: the demo hand-writes a GitHub sign-in into the machine rows',
    ],
    [
        'row12',
        'one act fewer above it: the demo hand-writes a GitHub sign-in into the machine rows',
    ],
    [
        'row13',
        'one act fewer above it: the demo hand-writes a GitHub sign-in into the machine rows',
    ],
    [
        'row14',
        'one act fewer above it: the demo hand-writes a GitHub sign-in into the machine rows',
    ],
    [
        'row15',
        'one act fewer above it: the demo hand-writes a GitHub sign-in into the machine rows',
    ],
    [
        'row16',
        'one act fewer above it: the demo hand-writes a GitHub sign-in into the machine rows',
    ],
    [
        'group03',
        'one act fewer above it: the demo hand-writes a GitHub sign-in into the machine rows',
    ],
    [
        'text',
        'the demo\'s hand-written "Sign development-linux in to GitHub…" row is absent; Rules ends the list',
    ],
];

// value: a decided difference no measured state reaches, since only a typed query lists the Actions: the demo adds two
// value: rows from its own script state, "Free space on Mac mini…" (`S.freed`) and "Update the macOS system image…"
// value: (`S.img`); the built palette lists only the acts it forms from what the source serves (each machine's acts,
// value: Add a device, a spawn per Machinefile), so both are absent. Pinned by found.test.ts.

// value: an act carried out begins an operation on the open machine, whose dot in the sidebar turns busy.
const BEGUN = '.nl .ni.child[aria-current=page] .dot[data-tone=busy]';

// value: the ⋯ menu F6 A of a machine's header: its box and its items.
const MENU_PARTS: readonly Part[] = [
    ['menu', '#ovl .mmenu', '#ovl .mmenu'],
    ['item', '#ovl .mmenu [role=menuitem]', '#ovl .mmenu [role=menuitem]'],
];

type Asked = {
    readonly id: string;
    readonly keys?: State['keys'];
    readonly machine: string;
    readonly press?: readonly string[];
    readonly row?: string;
};

// value: the button a machine's or a device's header opens its ⋯ menu with, named as both sides name it.
const more = (name: string): string => `More actions for ${name}`;

function confirmation({ id, keys, machine, press, row }: Asked): State {
    return {
        counted: SAID,
        decided: [],
        demo: `/machine/${machine}/overview`,
        id,
        ...(keys === undefined ? {} : { keys }),
        lot: 'overlays',
        over: '#ovl',
        parts: CONFIRM_PARTS,
        press: press ?? [FIND, row ?? ''],
        route: `#/machine/${machine}/overview`,
        widths: [1440, 390],
    };
}

// invariant: each confirmation of the v9 proof that the built shell can open is opened as a visitor opens it: from the
// invariant: palette on its machine's route, from the ⋯ of its machine's or device's header, or Check now from its
// invariant: Machinefile tab; Back up is opened from the Backups tab's "Back up now…", which the built tab does not
// invariant: draw, so it is measured once it does.
export const STATES: readonly State[] = [
    confirmation({
        id: 'stop',
        keys: { done: BEGUN, verb: 'Stop' },
        machine: 'development-linux',
        row: 'Stop development-linux…',
    }),
    confirmation({ id: 'start', machine: 'tmp-bench4', row: 'Start tmp-bench4…' }),
    confirmation({
        id: 'restart',
        machine: 'tmp-desktop1-build',
        row: 'Restart tmp-desktop1-build…',
    }),
    confirmation({
        id: 'rebuild',
        keys: { done: BEGUN, typed: 'development-macos', verb: 'Rebuild' },
        machine: 'development-macos',
        row: 'Rebuild development-macos…',
    }),
    confirmation({
        id: 'delete',
        keys: { done: BEGUN, typed: 'tmp-bench4', verb: 'Delete' },
        machine: 'tmp-bench4',
        row: 'Delete tmp-bench4…',
    }),
    confirmation({
        id: 'stop-menu',
        keys: { done: BEGUN, verb: 'Stop' },
        machine: 'development-linux',
        press: [more('development-linux'), 'Stop…'],
    }),
    confirmation({
        id: 'retry',
        machine: 'mac-mini-old',
        press: [more('Mac mini (old)'), 'Try again now…'],
    }),
    {
        ...confirmation({ id: 'check-now', machine: 'mac-mini', press: ['Check now'] }),
        demo: '/machine/mac-mini/machinefile',
        route: '#/machine/mac-mini/machinefile',
    },
    {
        decided: [],
        demo: '/machine/development-linux/overview',
        id: 'menu',
        lot: 'overlays',
        over: '#ovl',
        parts: MENU_PARTS,
        press: [more('development-linux')],
        route: '#/machine/development-linux/overview',
        widths: [1440, 390],
    },
    {
        counted: { inside: '#ovl .sheet', most: 90 },
        decided: [
            [
                'text',
                'the plan counts the checks the Library serves for the entry (9); the demo adds seven base system checks (disk encryption, firewall, sign-in, security updates and three accounts) that library.list does not serve, and an unserved field is never drawn from the fixture',
            ],
        ],
        demo: '/machine/mac-mini/overview',
        id: 'spawn',
        lot: 'overlays',
        over: '#ovl',
        parts: SPAWN_PARTS,
        press: [FIND, 'Spawn here on Mac mini…'],
        route: '#/machine/mac-mini/overview',
        widths: [1440, 390],
    },
    {
        decided: SIGN_IN,
        demo: '/machine/development-linux/overview',
        id: 'palette',
        lot: 'overlays',
        over: '#pal',
        parts: PALETTE_PARTS,
        press: [FIND],
        route: '#/machine/development-linux/overview',
        widths: [1440, 390],
    },
];
