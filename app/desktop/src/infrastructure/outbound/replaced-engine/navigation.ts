import type { Navigation, NavigationEntry, NavigationGroup, Space } from '@spwn/extension';

type Listed = readonly (readonly [label: string, mark: string])[];

type Titled = readonly (readonly [title: string, entries: Listed])[];

// value: the entries the replaced engine cannot give, written here until the engine of this tree answers its
// value: navigation. What this file answers for a recorded world is `specs/navigation/navigation.read.json`: the
// value: document the engine of this tree will have to give, so the swap removes this file and keeps the menu.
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

const AGENT: Titled = [
    [
        'Workforce',
        [
            ['Agents', 'agent'],
            ['Teams', 'team'],
            ['Sandboxes', 'globe'],
        ],
    ],
    ['Extensions', [['Bridge', 'link']]],
];

const OS: Titled = [
    [
        'Work',
        [
            ['Studios', 'globe'],
            ['Projects', 'folder'],
            ['Workflows', 'flow'],
        ],
    ],
    ['Knowledge', [['Wiki', 'book']]],
    [
        'Extensions',
        [
            ['Specs', 'specs'],
            ['Design', 'shapes'],
        ],
    ],
];

// value: the data colours a machine's dot takes, in the order machines are listed.
export const COLOURS = [
    'blue',
    'purple',
    'teal',
    'indigo',
    'pink',
    'sky',
    'lilac',
    'slate',
] as const;

function group(space: Space, title: string | undefined, listed: Listed): NavigationGroup {
    return {
        entries: listed.map(([label, mark]) => ({
            label,
            mark,
            nested: false,
            page: `${space}/${label.toLowerCase()}`,
        })),
        ...(title === undefined ? {} : { title }),
    };
}

type Listing = {
    readonly here: boolean;
    readonly machines: readonly string[];
    readonly name: string;
};

function machines(macs: readonly Listing[], unread: NavigationGroup['unread']): NavigationGroup {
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
    return { entries, title: 'Machines', ...(unread === undefined ? {} : { unread }) };
}

/**
 * The navigation of the three spaces, the Macs and machines of the engine in their group of Machine; `unread`
 * when the engine has not read them, so the group says so and lists none.
 */
export function navigationOf(
    macs: readonly Listing[],
    unread: NavigationGroup['unread'],
): Navigation {
    return {
        agent: [
            group('agent', undefined, OPENING),
            ...AGENT.map(([title, listed]) => group('agent', title, listed)),
        ],
        machine: [
            group('machine', undefined, OPENING),
            machines(macs, unread),
            group('machine', 'Extensions', MACHINE),
        ],
        os: [
            group('os', undefined, OPENING),
            ...OS.map(([title, listed]) => group('os', title, listed)),
        ],
    };
}
