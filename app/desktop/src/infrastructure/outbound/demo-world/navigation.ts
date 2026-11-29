import type {
    Contribution,
    Navigation,
    NavigationEntry,
    NavigationGroup,
    Space,
} from '../../../application/gateway/engine.ts';

type Listed = readonly (readonly [name: string, label: string, mark: string, note?: string])[];

/** The page of a Mac or a machine of the demo world, from its name. */
export function housed(name: string): string {
    return `machine/at:${name}`;
}

/** The page an extension contributes. */
export function contributed(contribution: Contribution): string {
    return `${contribution.space}/${contribution.name}`;
}

function group(space: Space, title: string | undefined, listed: Listed): NavigationGroup {
    return {
        entries: listed.map(([name, label, mark, note]): NavigationEntry => ({
            label,
            mark,
            nested: false,
            page: `${space}/${name}`,
            ...(note === undefined ? {} : { note: { text: note, urgent: false } }),
        })),
        title,
        unread: undefined,
    };
}

const OPENING: Listed = [
    ['overview', 'Overview', 'grid'],
    ['library', 'Library', 'library'],
];

// value: the two Macs and the three machines of the reference, each machine under its Mac and in its colour.
const MACHINES: readonly (readonly [label: string, mark: string, nested: boolean])[] = [
    ['This Mac', 'mac', false],
    ['linux-dev', 'blue', true],
    ['macos-dev', 'purple', true],
    ['Mac mini', 'mac', false],
    ['demo', 'teal', true],
];

// value: what the demo world supplies for an extension, by the title of its contribution: the mark of its entry,
// value: since the list of the program declares none yet, and the note its row carries, urgent when it waits for
// value: the owner. An extension it knows nothing of is listed under a plain mark, with no note.
const SUPPLIED: Readonly<
    Record<string, { readonly mark: string; readonly note?: string; readonly urgent?: true }>
> = {
    Accounts: { mark: 'key', note: '1', urgent: true },
    Activity: { mark: 'pulse' },
    Automations: { mark: 'layers' },
    Awake: { mark: 'sun' },
    Bridge: { mark: 'link' },
    Ports: { mark: 'arrows', note: '3' },
    Storage: { mark: 'disk', note: '412 GB' },
};

// invariant: the group of the extensions of a space is the contributions of the program for that space, in the
// invariant: order the program lists them, and nothing the demo world would list by hand; a space no extension
// invariant: adds to has no such group.
function extended(space: Space, contributions: readonly Contribution[]): NavigationGroup[] {
    const entries = contributions
        .filter((contribution) => contribution.space === space)
        .map((contribution): NavigationEntry => {
            const supplied = SUPPLIED[contribution.title];
            return {
                label: contribution.title,
                mark: supplied?.mark ?? 'grid',
                nested: false,
                page: contributed(contribution),
                ...(supplied?.note === undefined
                    ? {}
                    : { note: { text: supplied.note, urgent: supplied.urgent === true } }),
            };
        });
    return entries.length === 0 ? [] : [{ entries, title: 'Extensions', unread: undefined }];
}

/**
 * The navigation of the demo world: the three trees of the reference, with the notes its rows carry, the group of
 * the extensions of each space drawn from the contributions of the program, and what waits for the owner outside
 * the spaces.
 */
export function navigation(contributions: readonly Contribution[]): Navigation {
    return {
        agent: [
            group('agent', undefined, OPENING),
            group('agent', 'Workforce', [
                ['agents', 'Agents', 'agent', '6'],
                ['teams', 'Teams', 'team', '3'],
                ['sandboxes', 'Sandboxes', 'world', '2'],
            ]),
            ...extended('agent', contributions),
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
            ...extended('machine', contributions),
        ],
        os: [
            group('os', undefined, OPENING),
            group('os', 'Work', [
                ['studios', 'Studios', 'world', '2'],
                ['projects', 'Projects', 'folder', '3'],
                ['workflows', 'Workflows', 'flow', '3'],
            ]),
            group('os', 'Knowledge', [['wiki', 'Wiki', 'book']]),
            ...extended('os', contributions),
        ],
        waiting: { inbox: 2, settings: 1 },
    };
}
