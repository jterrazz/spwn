import type {
    Contribution,
    Navigation,
    NavigationEntry,
    NavigationGroup,
    NavigationPlace,
    Space,
} from '../../../application/gateway/engine.ts';
import { AROUND, first } from '../../../application/navigation/state.ts';
import type { Card, Quantity } from '../../../application/page/document.ts';
import { count, gigabytes } from './cells.ts';
import { libraried } from './library.ts';
import { housed, HOUSES } from './machines.ts';
import type { House } from './machines.ts';

type Listed = readonly (readonly [name: string, label: string, mark: string, note?: number])[];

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
            ...(note === undefined ? {} : { note: { amount: count(note), urgent: false } }),
        })),
        title,
        unread: undefined,
    };
}

const OPENING: Listed = [
    ['overview', 'Overview', 'grid'],
    ['library', 'Library', 'library'],
];

// value: what the demo world supplies for an extension, by the name the program declares it under: the mark of its
// value: entry, since the list of the program declares none yet; the note its row carries, urgent when it waits for
// value: the owner; and what is said of it on one machine, when it has a page there. An extension it knows nothing
// value: of is listed under a plain mark, with no note, and has no page on a machine.
const SUPPLIED: Readonly<
    Record<
        string,
        {
            readonly mark: string;
            readonly note?: Quantity;
            readonly scoped?: string;
            readonly urgent?: true;
        }
    >
> = {
    accounts: { mark: 'key', note: count(1), scoped: '1 sign-in needs you', urgent: true },
    activity: { mark: 'pulse', scoped: 'CPU 22 % · 6.1 GB' },
    automations: { mark: 'layers', scoped: '1 job runs by itself' },
    awake: { mark: 'sun' },
    bridge: { mark: 'link' },
    ports: { mark: 'arrows', note: count(3), scoped: '2 listening · 1 shared' },
    storage: { mark: 'disk', note: gigabytes(412), scoped: '41 of 64 GB' },
};

// invariant: the group of the extensions of a space is the contributions of the program for that space, in the
// invariant: order the program lists them, and nothing the demo world would list by hand; a space no extension
// invariant: adds to has no such group.
function extended(space: Space, contributions: readonly Contribution[]): NavigationGroup[] {
    const entries = contributions
        .filter((contribution) => contribution.space === space)
        .map((contribution): NavigationEntry => {
            const supplied = SUPPLIED[contribution.name];
            return {
                label: contribution.title,
                mark: supplied?.mark ?? 'grid',
                nested: false,
                page: contributed(contribution),
                ...(supplied?.note === undefined
                    ? {}
                    : { note: { amount: supplied.note, urgent: supplied.urgent === true } }),
            };
        });
    return entries.length === 0 ? [] : [{ entries, title: 'Extensions', unread: undefined }];
}

function entry(house: House): NavigationEntry {
    return {
        label: house.name,
        mark: house.colour ?? 'mac',
        nested: house.colour !== undefined,
        page: housed(house.name),
    };
}

type Domain = { readonly entry: NavigationEntry; readonly says: string };

// invariant: the domains of a machine are the extensions of the program that add to Machine and have a page on one
// invariant: machine, in the order the program lists them: each is opened under the page of the machine.
function domains(house: House, contributions: readonly Contribution[]): Domain[] {
    return contributions.flatMap((contribution): Domain[] => {
        const supplied = SUPPLIED[contribution.name];
        return contribution.space !== 'machine' || supplied?.scoped === undefined
            ? []
            : [
                  {
                      entry: {
                          label: contribution.title,
                          mark: supplied.mark,
                          nested: false,
                          page: `${housed(house.name)}/${contribution.name}`,
                      },
                      says: supplied.scoped,
                  },
              ];
    });
}

function rooms(house: House): Domain[] {
    const home = housed(house.name);
    return [
        {
            entry: { label: 'Plugins', mark: 'plugin', nested: false, page: `${home}/plugins` },
            says: '4 carried · 1 not in its file',
        },
        {
            entry: {
                label: 'Machinefile',
                mark: 'file',
                nested: false,
                page: `${home}/machinefile`,
            },
            says: `${house.follows ?? 'none'} · 2 lines drifted`,
        },
    ];
}

/** The sections of a machine, as cards: its own pages after the first, then its domains, each with what is said of it. */
export function sections(house: House, contributions: readonly Contribution[]): Card[] {
    return [...rooms(house), ...domains(house, contributions)].map(
        (section): Card => ({
            label: section.entry.label,
            line: section.says,
            mark: section.entry.mark,
            nested: false,
            opens: section.entry.page,
        }),
    );
}

function place(house: House, contributions: readonly Contribution[]): NavigationPlace {
    const home: NavigationEntry = {
        label: 'Home',
        mark: 'grid',
        nested: false,
        page: housed(house.name),
    };
    return {
        back: { label: 'All machines', page: first('machine') },
        badge: house.badge,
        entry: entry(house),
        groups: [
            {
                entries: [home, ...rooms(house).map((room) => room.entry)],
                title: undefined,
                unread: undefined,
            },
            {
                entries: domains(house, contributions).map((domain) => domain.entry),
                title: 'Its domains',
                unread: undefined,
            },
        ],
    };
}

function waiting(contributions: readonly Contribution[]): NonNullable<Navigation['inbox']> {
    const page = (name: string): string => {
        const found = contributions.find((contribution) => contribution.name === name);
        return found === undefined ? first('machine') : contributed(found);
    };
    const said = (label: string, mark: string, to: string): NavigationEntry => ({
        label,
        mark,
        nested: false,
        page: to,
    });
    return {
        needs: [
            said('Local Network is missing', 'sliders', AROUND.settings),
            said('GitHub sign-in expired on linux-dev', 'key', page('accounts')),
        ],
        waits: [
            said('linux-dev drifted from its file', 'file', libraried('machine')),
            said('38 GB can be freed on This Mac', 'disk', page('storage')),
        ],
    };
}

/**
 * The navigation of the demo world: the three trees of the reference, with the notes its rows carry, the group of
 * the extensions of each space drawn from the contributions of the program, the tree of each Mac and machine, and
 * what waits for the owner outside the spaces.
 */
export function navigation(contributions: readonly Contribution[]): Navigation {
    return {
        agent: [
            group('agent', undefined, OPENING),
            group('agent', 'Workforce', [
                ['agents', 'Agents', 'agent', 6],
                ['teams', 'Teams', 'team', 3],
                ['sandboxes', 'Sandboxes', 'world', 2],
            ]),
            ...extended('agent', contributions),
        ],
        inbox: waiting(contributions),
        machine: [
            group('machine', undefined, OPENING),
            { entries: HOUSES.map((house) => entry(house)), title: 'Machines', unread: undefined },
            ...extended('machine', contributions),
        ],
        os: [
            group('os', undefined, OPENING),
            group('os', 'Work', [
                ['studios', 'Studios', 'world', 2],
                ['projects', 'Projects', 'folder', 3],
                ['workflows', 'Workflows', 'flow', 3],
            ]),
            group('os', 'Knowledge', [['wiki', 'Wiki', 'book']]),
            ...extended('os', contributions),
        ],
        places: HOUSES.map((house) => place(house, contributions)),
        waiting: { inbox: 2, settings: 1 },
    };
}
