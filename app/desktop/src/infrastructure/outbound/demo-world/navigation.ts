import type {
    Navigation,
    NavigationEntry,
    NavigationGroup,
    Space,
} from '../../../application/gateway/engine.ts';
import { paged } from './cells.ts';

type Listed = readonly (readonly [label: string, mark: string, note?: string, urgent?: boolean])[];

/** The page of a Mac or a machine of the demo world, from its name. */
export function housed(name: string): string {
    return `machine/at:${name}`;
}

function group(space: Space, title: string | undefined, listed: Listed): NavigationGroup {
    return {
        entries: listed.map(([label, mark, note, urgent]): NavigationEntry => ({
            label,
            mark,
            nested: false,
            page: paged(space, label),
            ...(note === undefined ? {} : { note: { text: note, urgent: urgent === true } }),
        })),
        title,
        unread: undefined,
    };
}

const OPENING: Listed = [
    ['Overview', 'grid'],
    ['Library', 'library'],
];

// value: the two Macs and the three machines of the reference, each machine under its Mac and in its colour.
const MACHINES: readonly (readonly [label: string, mark: string, nested: boolean])[] = [
    ['This Mac', 'mac', false],
    ['linux-dev', 'blue', true],
    ['macos-dev', 'purple', true],
    ['Mac mini', 'mac', false],
    ['demo', 'teal', true],
];

/** The navigation of the demo world: the three trees of the reference, with the notes its rows carry. */
export const NAVIGATION: Navigation = {
    agent: [
        group('agent', undefined, OPENING),
        group('agent', 'Workforce', [
            ['Agents', 'agent', '6'],
            ['Teams', 'team', '3'],
            ['Sandboxes', 'world', '2'],
        ]),
        group('agent', 'Extensions', [['Bridge', 'link']]),
    ],
    machine: [
        group('machine', undefined, OPENING),
        {
            entries: MACHINES.map(([label, mark, nested]) => ({
                label,
                mark,
                nested,
                page: housed(label),
            })),
            title: 'Machines',
            unread: undefined,
        },
        group('machine', 'Extensions', [
            ['Activity', 'pulse'],
            ['Storage', 'disk', '412 GB'],
            ['Ports', 'arrows', '3'],
            ['Accounts', 'key', '1', true],
            ['Awake', 'sun'],
            ['Automations', 'layers'],
        ]),
    ],
    os: [
        group('os', undefined, OPENING),
        group('os', 'Work', [
            ['Studios', 'world', '2'],
            ['Projects', 'folder', '3'],
            ['Workflows', 'flow', '3'],
        ]),
        group('os', 'Knowledge', [['Wiki', 'book']]),
        group('os', 'Extensions', [
            ['Specs', 'specs'],
            ['Design', 'design'],
        ]),
    ],
};
