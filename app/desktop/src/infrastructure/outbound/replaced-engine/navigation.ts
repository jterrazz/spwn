import type {
    Navigation,
    NavigationEntry,
    NavigationGroup,
    Space,
} from '../../../application/gateway/engine.ts';

type Listed = readonly (readonly [label: string, mark: string])[];

// value: the entries the replaced engine cannot give, written here until the engine of this tree answers its
// value: navigation: the two pages that open each space, the groups of Agent and of OS, and the extensions of Machine.
const OPENING: Listed = [
    ['Overview', 'grid'],
    ['Library', 'library'],
];

const MACHINE: Listed = [
    ['Activity', 'pulse'],
    ['Storage', 'disk'],
    ['Ports', 'arrows'],
    ['Accounts', 'key'],
    ['Awake', 'sun'],
    ['Automations', 'layers'],
];

const AGENT: readonly (readonly [title: string, entries: Listed])[] = [
    [
        'Workforce',
        [
            ['Agents', 'agent'],
            ['Teams', 'team'],
            ['Worlds', 'world'],
        ],
    ],
    ['Extensions', [['Bridge', 'link']]],
];

const OS: readonly (readonly [title: string, entries: Listed])[] = [
    [
        'Work',
        [
            ['Studios', 'world'],
            ['Projects', 'folder'],
            ['Workflows', 'flow'],
        ],
    ],
    [
        'Knowledge',
        [
            ['Wiki', 'book'],
            ['Specs', 'specs'],
            ['Design', 'design'],
        ],
    ],
];

// value: the data colours a machine's dot takes, in the order machines are listed.
const COLOURS = ['blue', 'purple', 'teal', 'indigo', 'pink', 'sky', 'lilac', 'slate'] as const;

function group(space: Space, title: string | undefined, listed: Listed): NavigationGroup {
    return {
        entries: listed.map(([label, mark]) => ({
            label,
            mark,
            nested: false,
            page: `${space}/${label.toLowerCase()}`,
        })),
        title,
    };
}

type Listing = {
    readonly here: boolean;
    readonly machines: readonly string[];
    readonly name: string;
};

function machines(macs: readonly Listing[]): NavigationGroup {
    let listed = 0;
    const entries: NavigationEntry[] = [];
    for (const mac of macs) {
        entries.push({
            label: mac.here ? 'This Mac' : mac.name,
            mark: 'mac',
            nested: false,
            page: `machine/mac:${mac.name}`,
        });
        for (const name of mac.machines) {
            entries.push({
                label: name,
                mark: COLOURS[listed % COLOURS.length] ?? COLOURS[0],
                nested: true,
                page: `machine/vm:${mac.name}/${name}`,
            });
            listed += 1;
        }
    }
    return { entries, title: 'Machines' };
}

/** The navigation of the three spaces, the Macs and machines of the engine in their group of Machine. */
export function navigationOf(macs: readonly Listing[]): Navigation {
    return {
        agent: [
            group('agent', undefined, OPENING),
            ...AGENT.map(([title, listed]) => group('agent', title, listed)),
        ],
        machine: [
            group('machine', undefined, OPENING),
            machines(macs),
            group('machine', 'Extensions', MACHINE),
        ],
        os: [
            group('os', undefined, OPENING),
            ...OS.map(([title, listed]) => group('os', title, listed)),
        ],
    };
}
