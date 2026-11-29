import type {
    Card,
    Navigation,
    NavigationEntry,
    NavigationGroup,
    NavigationPlace,
    Space,
} from '@spwn/extension';

import type { Contribution } from '../../../application/gateway/engine.ts';
import { AROUND, first } from '../../../application/navigation/state.ts';
import { count } from './cells.ts';
import { declared, EXTENDING } from './declared.ts';
import { housed, HOUSES } from './houses.ts';
import type { House } from './houses.ts';
import { libraried } from './shelves.ts';
import type { StandIns } from './stand-in.ts';

type Listed = readonly (readonly [name: string, label: string, mark: string, note?: number])[];

function group(space: Space, title: string | undefined, listed: Listed): NavigationGroup {
    return {
        entries: listed.map(([name, label, mark, note]): NavigationEntry => ({
            label,
            mark,
            nested: false,
            page: `${space}/${name}`,
            ...(note === undefined ? {} : { note: { amount: count(note), urgent: false } }),
        })),
        ...(title === undefined ? {} : { title }),
    };
}

const OPENING: Listed = [
    ['overview', 'Overview', 'grid'],
    ['library', 'Library', 'library'],
];

// invariant: the group of the extensions of a space is the contributions of the program for that space, in the
// invariant: order the program lists them, and nothing the demo would list by hand; a space no extension
// invariant: adds to has no such group. A row carries the count of what its checks found, urgent when one finding
// invariant: waits for the owner.
function extended(space: Space, contributions: readonly Contribution[]): NavigationGroup[] {
    const entries = declared(contributions)
        .filter((known) => known.contribution.space === space)
        .map(({ contribution, findings, page }): NavigationEntry => ({
            label: contribution.title,
            mark: EXTENDING,
            nested: false,
            page,
            ...(findings.length === 0
                ? {}
                : {
                      note: {
                          amount: count(findings.length),
                          urgent: findings.some((finding) => finding.needs),
                      },
                  }),
        }));
    return entries.length === 0 ? [] : [{ entries, title: 'Extensions' }];
}

function entry(house: House): NavigationEntry {
    return {
        label: house.name,
        mark: house.colour ?? 'mac',
        nested: house.colour !== undefined,
        page: housed(house.name),
    };
}

type Domain = { readonly entry: NavigationEntry; readonly says: string | undefined };

// invariant: the domains of a machine are the extensions of the program that add to Machine, in the order the
// invariant: program lists them: each is opened under the page of the machine, and says the line its page reads
// invariant: on a machine, when something stands in for it.
function domains(
    house: House,
    contributions: readonly Contribution[],
    standIns: StandIns,
): Domain[] {
    return contributions
        .filter((contribution) => contribution.space === 'machine')
        .map((contribution) => ({
            entry: {
                label: contribution.title,
                mark: EXTENDING,
                nested: false,
                page: `${housed(house.name)}/${contribution.name}`,
            },
            says: standIns[contribution.name]?.onMachine?.says,
        }));
}

function owned(house: House): Domain[] {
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

/**
 * The sections of a machine, as cards: its own pages after the first, then the domains something stands in
 * for, each with the line its page reads on a machine.
 */
export function sections(
    house: House,
    contributions: readonly Contribution[],
    standIns: StandIns,
): Card[] {
    return [...owned(house), ...domains(house, contributions, standIns)].flatMap(
        (section): Card[] =>
            section.says === undefined
                ? []
                : [
                      {
                          label: section.entry.label,
                          line: section.says,
                          mark: section.entry.mark,
                          nested: false,
                          opens: section.entry.page,
                      },
                  ],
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
                entries: [home, ...owned(house).map((own) => own.entry)],
            },
            {
                entries: domains(house, contributions, {}).map((domain) => domain.entry),
                title: 'Its domains',
            },
        ],
    };
}

function said(label: string, mark: string, page: string): NavigationEntry {
    return { label, mark, nested: false, page };
}

// invariant: what waits for the owner is what the demo finds outside the extensions, then what the checks of
// invariant: the extensions found, each opening the page of its extension.
function waiting(contributions: readonly Contribution[]): NonNullable<Navigation['inbox']> {
    const found = declared(contributions).flatMap(({ findings, page }) =>
        findings.map((finding) => ({ finding, row: said(finding.says, finding.mark, page) })),
    );
    return {
        needs: [
            said('Local Network is missing', 'sliders', AROUND.settings),
            ...found.filter(({ finding }) => finding.needs).map(({ row }) => row),
        ],
        waits: [
            said('linux-dev drifted from its file', 'file', libraried('machine')),
            ...found.filter(({ finding }) => !finding.needs).map(({ row }) => row),
        ],
    };
}

/**
 * The navigation of the demo: the three trees of the reference, with the notes its rows carry, the group of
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
                ['sandboxes', 'Sandboxes', 'globe', 2],
            ]),
            ...extended('agent', contributions),
        ],
        inbox: waiting(contributions),
        machine: [
            group('machine', undefined, OPENING),
            { entries: HOUSES.map((house) => entry(house)), title: 'Machines' },
            ...extended('machine', contributions),
        ],
        os: [
            group('os', undefined, OPENING),
            group('os', 'Work', [
                ['studios', 'Studios', 'globe', 2],
                ['projects', 'Projects', 'folder', 3],
                ['workflows', 'Workflows', 'flow', 3],
            ]),
            group('os', 'Knowledge', [
                ['wiki', 'Wiki', 'book'],
                ['specs', 'Specs', 'specs'],
            ]),
            ...extended('os', contributions),
        ],
        places: HOUSES.map((house) => place(house, contributions)),
        waiting: { inbox: 2, settings: 1 },
    };
}
