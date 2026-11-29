import type { Asked } from '../../../application/gateway/engine.ts';
import type {
    Action,
    Block,
    Card,
    PageDocument,
    Tile,
} from '../../../application/page/document.ts';
import { badge, call, count, gigabytes, opening, pressed, quiet } from './cells.ts';
import { housed, HOUSES } from './houses.ts';
import type { Check, House } from './houses.ts';
import { machinefile, plugins } from './rooms.ts';
import { libraried } from './shelves.ts';

//@@ houses.ts
import type { Cell, Preview, Reading, Tone } from '../../../application/page/document.ts';
import { ago, amount, count, gigabytes, percent, plain, series } from './cells.ts';

/** The page of a Mac or a machine of the demo world, from its name. */
export function housed(name: string): string {
    return `machine/at:${name}`;
}

// value: where a check of health leads: a page of the machine, a page an extension contributes, the Library, or a
// value: call made on the machine.
type Way =
    | { readonly call: string; readonly kind: 'call' }
    | { readonly kind: 'extension'; readonly name: string }
    | { readonly kind: 'library' }
    | { readonly kind: 'none' };

/** One check of the health of a house: its state under a tone, what was read, and the button that answers it. */
export type Check = {
    readonly label: string;
    readonly read: string;
    readonly state: string;
    readonly tone: Tone;
    readonly way: Way;
};

/**
 * A Mac or a machine of the reference: its name, the colour it is known by when it is a machine, the Mac it is
 * `on`, what is said under its name, its state, the Machinefile it follows and what is said of it in a card, what
 * its card shows, its figures, its checks and its facts.
 */
export type House = {
    readonly badge: { readonly text: string; readonly tone: Tone };
    readonly carded?: string;
    readonly colour?: string;
    readonly facts: readonly { readonly label: string; readonly value: Cell }[];
    readonly figures?: readonly { readonly reads: Reading; readonly title: string }[];
    readonly follows?: string;
    readonly health: readonly Check[];
    readonly name: string;
    readonly on?: string;
    readonly preview?: Preview;
    readonly says: string;
};

const DAY = 1440;
const NONE: Way = { kind: 'none' };

function fact(label: string, value: Cell): { readonly label: string; readonly value: Cell } {
    return { label, value };
}

function figure(
    title: string,
    reads: Reading,
): { readonly reads: Reading; readonly title: string } {
    return { reads, title };
}

function sized(value: number, of?: number): Reading {
    return { amount: gigabytes(value, of), kind: 'amount' };
}

const RESTING: Reading = { figure: undefined, kind: 'said', words: 'not running' };

const REACHABLE: Check = {
    label: '',
    read: 'answers in 12 ms',
    state: 'Reachable',
    tone: 'ok',
    way: NONE,
};
const DRIFTED: Check = {
    label: 'Open',
    read: '2 lines differ since the last apply',
    state: 'Drifted from its Machinefile',
    tone: 'warn',
    way: { kind: 'library' },
};
const EXPIRED: Check = {
    label: 'Sign in',
    read: 'GitHub · sign in again',
    state: '1 sign-in expired',
    tone: 'warn',
    way: { kind: 'extension', name: 'accounts' },
};

const MAC = [
    fact('Chip', plain('Apple silicon')),
    fact('Memory', amount(gigabytes(32))),
    fact('Disk', amount(gigabytes(412, 994))),
    fact('Machines', amount(count(2, { things: 'running' }))),
];

/** The two Macs and the three machines of the reference, each machine after its Mac. */
export const HOUSES: readonly House[] = [
    {
        badge: { text: 'Online', tone: 'ok' },
        facts: MAC,
        health: [
            {
                label: '',
                read: 'answers on this Mac',
                state: 'Engine running',
                tone: 'ok',
                way: NONE,
            },
            {
                label: 'Open',
                read: 'no keep-awake held',
                state: 'Sleeps normally',
                tone: 'ok',
                way: { kind: 'extension', name: 'awake' },
            },
            { label: '', read: 'no release waits', state: 'Up to date', tone: 'ok', way: NONE },
        ],
        name: 'This Mac',
        says: 'MacBook Pro · macOS 26 · the engine runs here',
    },
    {
        badge: { text: 'Running', tone: 'ok' },
        carded: 'Linux workspace · follows web-workstation',
        colour: 'blue',
        facts: [
            fact('Image', plain('Ubuntu 24.04')),
            fact('CPU', amount(count(4, { things: 'cores' }))),
            fact('Memory', amount(gigabytes(8))),
            fact('Disk', amount(gigabytes(41, 64))),
            fact('Network', plain('behind its Mac')),
            fact('Born', { at: ago(12 * DAY), kind: 'instant' }),
        ],
        figures: [
            figure('CPU', { amount: percent(22), kind: 'amount' }),
            figure('Memory', sized(6.1, 8)),
            figure('Disk', sized(41, 64)),
        ],
        follows: 'web-workstation',
        health: [REACHABLE, DRIFTED, EXPIRED],
        name: 'linux-dev',
        on: 'This Mac',
        preview: {
            kind: 'series',
            measured: 'CPU',
            series: series(11, 48, { ceiling: 100, measure: 1 }),
            span: 360,
        },
        says: 'Linux workspace · on This Mac · from the template Web workstation',
    },
    {
        badge: { text: 'Running', tone: 'ok' },
        carded: 'macOS workspace · follows design-bench',
        colour: 'purple',
        facts: [
            fact('Image', plain('macOS 26')),
            fact('CPU', amount(count(6, { things: 'cores' }))),
            fact('Memory', amount(gigabytes(12))),
            fact('Disk', amount(gigabytes(63, 80))),
            fact('Network', plain('behind its Mac')),
            fact('Born', { at: ago(3 * DAY), kind: 'instant' }),
        ],
        figures: [
            figure('CPU', { amount: percent(11), kind: 'amount' }),
            figure('Memory', sized(8.3, 12)),
            figure('Disk', sized(63, 80)),
        ],
        follows: 'design-bench',
        health: [REACHABLE, DRIFTED],
        name: 'macos-dev',
        on: 'This Mac',
        preview: { at: ago(2), kind: 'screen' },
        says: 'macOS workspace · on This Mac · from the template Design bench',
    },
    {
        badge: { text: 'Online', tone: 'ok' },
        facts: MAC,
        health: [
            { ...REACHABLE, read: 'answers in 31 ms' },
            {
                label: 'Open',
                read: 'the always-on policy',
                state: 'Never sleeps',
                tone: 'ok',
                way: { kind: 'extension', name: 'awake' },
            },
        ],
        name: 'Mac mini',
        says: 'Mac mini · always on · reached from This Mac',
    },
    {
        badge: { text: 'Stopped', tone: 'plain' },
        carded: 'Linux workspace · follows agent-host',
        colour: 'teal',
        facts: [
            fact('Image', plain('Ubuntu 24.04')),
            fact('Disk', amount(gigabytes(18, 32))),
            fact('Network', plain('behind its Mac')),
            fact('Born', { at: ago(9 * DAY), kind: 'instant' }),
        ],
        figures: [figure('CPU', RESTING), figure('Memory', RESTING), figure('Disk', sized(18, 32))],
        follows: 'agent-host',
        health: [
            {
                label: 'Start',
                read: '2 days ago, by you',
                state: 'Stopped',
                tone: 'plain',
                way: { call: 'machines.start', kind: 'call' },
            },
        ],
        name: 'demo',
        on: 'Mac mini',
        preview: { at: ago(2 * DAY), kind: 'rest', says: 'its disk is kept', state: 'Stopped' },
        says: 'Linux workspace · on Mac mini · from the template agent-bench',
    },
];

//@@ -
/** What a page of a house is handed: the pages of the extensions the program lists, and the sections of its tree. */
export type Around = {
    readonly extension: (name: string) => string | undefined;
    readonly sections: readonly Card[];
};

function led(check: Check, house: House, around: Around): Action | undefined {
    switch (check.way.kind) {
        case 'call': {
            return call(check.label, check.way.call, { target: house.name });
        }
        case 'extension': {
            const page = around.extension(check.way.name);
            return page === undefined ? undefined : opening(check.label, page);
        }
        case 'library': {
            return opening(check.label, libraried('machine'));
        }
        case 'none': {
            return undefined;
        }
    }
}

function removal(house: House): Action {
    const disk = house.facts.find((known) => known.label === 'Disk')?.value;
    const kept = disk?.kind === 'amount' ? ` (${String(disk.amount.value)} GB)` : '';
    return call('Delete', 'machines.delete', {
        asks: {
            detail: `Its disk${kept} and everything on it that its Machinefile does not declare are lost. The Machinefile stays, so the machine can be made again.`,
            kind: 'name',
            label: 'Delete the machine',
            title: `Delete ${house.name}?`,
        },
        target: house.name,
        weight: 'danger',
    });
}

function acts(house: House): Action[] {
    if (house.on === undefined) {
        const terminal = call('Open terminal', 'machines.ssh', { target: house.name });
        return house.name === 'This Mac'
            ? [call('New machine', 'machines.create', { weight: 'primary' }), terminal]
            : [terminal];
    }
    if (house.badge.text === 'Stopped') {
        return [
            call('Start', 'machines.start', { target: house.name, weight: 'primary' }),
            removal(house),
        ];
    }
    return [
        call('Open terminal', 'machines.ssh', { target: house.name, weight: 'primary' }),
        call('Stop', 'machines.stop', {
            asks: {
                detail: 'What runs on it stops. Its disk is kept, and it starts again as it was.',
                kind: 'yes',
                label: 'Stop the machine',
                title: `Stop ${house.name}?`,
            },
            target: house.name,
        }),
        removal(house),
    ];
}

function told(title: string, figure: string, line: string): Tile {
    return { line, reads: { figure, kind: 'said', words: '' }, series: undefined, title };
}

function counted(title: string, value: number, line: string): Tile {
    return { line, reads: { amount: count(value), kind: 'amount' }, series: undefined, title };
}

const INSTALLED: Tile = {
    line: 'installed',
    reads: { amount: gigabytes(32), kind: 'amount' },
    series: undefined,
    title: 'Memory',
};

function summary(house: House, hosted: readonly House[]): Tile[] {
    const [kind = ''] = house.says.split(' · ');
    const needs = house.health.filter((check) => check.tone === 'warn').length;
    const middle =
        house.on === undefined
            ? [
                  counted(
                      'Machines',
                      hosted.length,
                      `${String(hosted.filter((known) => known.badge.text === 'Running').length)} running`,
                  ),
                  INSTALLED,
              ]
            : [
                  told('Its file', 'Drifted', `${house.follows ?? ''} · 2 lines differ`),
                  counted('Plugins', 4, '1 not in its file'),
              ];
    return [
        told('State', house.badge.text, kind),
        ...middle,
        counted('Needs you', needs, needs === 0 ? 'nothing' : 'see Health below'),
    ];
}

function need(house: House, around: Around): Block[] {
    const check = house.health.findLast((known) => known.tone === 'warn');
    if (check === undefined) {
        return [];
    }
    const action = led(check, house, around);
    return [
        {
            detail: `${check.read}.`,
            kind: 'notice',
            title: check.state,
            tone: 'warn',
            ...(action === undefined ? {} : { action }),
        },
    ];
}

function health(house: House, around: Around): Block {
    return {
        columns: ['Check', 'What was read', ''],
        kind: 'table',
        none: 'No check was read.',
        rows: house.health.map((check) => {
            const action = led(check, house, around);
            return [
                badge(check.tone, check.state),
                quiet(check.read),
                action === undefined ? quiet('') : pressed(action),
            ];
        }),
        title: 'Health',
    };
}

function carded(house: House): Card {
    return {
        badge: house.badge,
        label: house.name,
        line: house.carded ?? house.says,
        mark: house.colour ?? 'mac',
        nested: house.colour !== undefined,
        opens: housed(house.name),
        ...(house.figures === undefined ? {} : { figures: house.figures }),
        ...(house.preview === undefined ? {} : { preview: house.preview }),
    };
}

function home(house: House, around: Around): PageDocument {
    const hosted = HOUSES.filter((known) => known.on === house.name);
    const inside: Block[] =
        house.on === undefined
            ? [
                  {
                      across: 2,
                      aside: { kind: 'text', quiet: true, text: 'click one to enter it' },
                      cards: hosted.map((known) => carded(known)),
                      kind: 'cards',
                      title: `Machines on ${house.name}`,
                  },
              ]
            : [];
    const sections: Block[] =
        house.on === undefined
            ? []
            : [{ across: 3, cards: around.sections, kind: 'cards', title: 'Sections' }];
    return {
        actions: acts(house),
        blocks: [
            ...need(house, around),
            { kind: 'tiles', tiles: summary(house, hosted) },
            ...inside,
            health(house, around),
            ...sections,
            { facts: house.facts, kind: 'facts', title: 'Facts' },
        ],
        says: house.says,
    };
}

//@@ rooms.ts
import type { Asked } from '../../../application/gateway/engine.ts';
import type { Block, PageDocument } from '../../../application/page/document.ts';
import { badge, call, marked, opening, quiet } from './cells.ts';
import type { House } from './houses.ts';
import { libraried, machinefiled, written } from './shelves.ts';

// value: the kinds a plugin of a machine is of, in the order of the tabs, the first holding them all.
const KINDS = [
    { id: 'all', label: 'All', said: '' },
    { id: 'applications', label: 'Applications', said: 'application' },
    { id: 'settings', label: 'Settings', said: 'setting' },
    { id: 'machine', label: 'Machine settings', said: 'machine setting' },
] as const;

type Carried = readonly [
    name: string,
    kind: 1 | 2 | 3,
    machine: string,
    from: string,
    kept: boolean,
];

// value: the plugins the machines of the reference carry: each its name, its kind, its machine, where it comes
// value: from, and whether the file of its machine declares it.
const CARRIED: readonly Carried[] = [
    ['git', 1, 'linux-dev', 'pack web-development', true],
    ['zed', 1, 'linux-dev', 'pack web-development', true],
    ['tailscale', 1, 'macos-dev', 'pack remote-access', true],
    ['ghostty', 1, 'linux-dev', 'added by hand', false],
    ['git-signing', 2, 'linux-dev', 'pack web-development', true],
    ['zed keymap', 2, 'macos-dev', 'added by hand', false],
    ['keyboard and dock', 3, 'macos-dev', 'template Design bench', true],
];

/** The plugins a house carries, under the tab asked. */
export function plugins(house: House, asked: Asked): PageDocument {
    const picked = Math.max(
        0,
        KINDS.findIndex((kind) => kind.id === asked.tabs),
    );
    return {
        actions: [opening('Add from the Library', libraried('machine'), 'primary')],
        blocks: [
            {
                columns: ['Plugin', 'Kind', 'From', 'State'],
                kind: 'table',
                none: `No plugin of this kind on ${house.name}. Add one from the Library, or declare it in its Machinefile.`,
                rows: CARRIED.filter(
                    ([, kind, machine]) =>
                        machine === house.name && (picked === 0 || kind === picked),
                ).map(([name, kind, , from, kept]) => [
                    marked('plugin', name),
                    quiet(KINDS[kind].said),
                    quiet(from),
                    kept ? badge('ok', 'In its file') : badge('warn', 'Not in its file'),
                ]),
                title: '',
            },
        ],
        says: house.says,
        tabs: {
            options: KINDS.map(({ id, label }) => ({ id, label })),
            picked: KINDS[picked]?.id ?? 'all',
        },
    };
}

const PLAN = 'Apply would remove ghostty and reset git-signing. Or take both lines into the file.';

// value: what differs on the machines of the reference from the file each follows, and what an apply would do.
const DRIFT: readonly Block[] = [
    {
        aside: { kind: 'badge', text: '2 lines', tone: 'warn' },
        kind: 'code',
        lines: [
            { change: 'added', text: '+ ghostty: not in the file' },
            { change: 'changed', text: '~ git-signing: set by hand' },
        ],
        title: 'Drift',
    },
    {
        aside: { kind: 'badge', text: 'Nothing to install', tone: 'ok' },
        kind: 'words',
        text: PLAN,
        title: 'Plan',
    },
];

/** The Machinefile a house follows, as it is written, beside what drifted from it; a Mac follows none. */
export function machinefile(house: House): PageDocument {
    const file = house.follows;
    if (file === undefined) {
        return {
            blocks: [],
            none: 'A Mac is not made from a file. The machines it runs are.',
            says: house.says,
        };
    }
    return {
        actions: [
            call('Apply', 'machinefile.apply', {
                asks: {
                    detail: PLAN,
                    kind: 'yes',
                    label: 'Apply',
                    title: `Apply ${file} to ${house.name}?`,
                },
                target: house.name,
                weight: 'primary',
            }),
            call('Plan', 'machinefile.plan', { target: house.name }),
        ],
        blocks: [
            {
                kind: 'split',
                main: [
                    {
                        across: 1,
                        cards: [
                            {
                                label: file,
                                line: `Machinefile · machinefiles/${file}.yaml · your folder`,
                                mark: 'file',
                                nested: false,
                                opens: machinefiled(file),
                                trailing: 'Open in the Library',
                            },
                        ],
                        kind: 'cards',
                        title: '',
                    },
                    {
                        aside: { kind: 'badge', text: 'Applied 2 h ago', tone: 'ok' },
                        kind: 'code',
                        lines: written(file),
                        title: `${file}.yaml`,
                    },
                ],
                side: DRIFT,
            },
        ],
        says: house.says,
    };
}

//@@ -
/**
 * A page of a Mac or a machine, as the reference draws it: its first, Home, under no name; its plugins, under the
 * tab asked; and its Machinefile. Any other name has no document.
 */
export function lodge(
    kept: House,
    room: string,
    asked: Asked,
    around: Around,
): PageDocument | undefined {
    switch (room) {
        case '': {
            return home(kept, around);
        }
        case 'machinefile': {
            return machinefile(kept);
        }
        case 'plugins': {
            return plugins(kept, asked);
        }
        default: {
            return undefined;
        }
    }
}
