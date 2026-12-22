import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Query } from '../../../../../application/routes/route.ts';
import { identity } from './title.ts';

// value: the tags the owner features, each a sector of the Library (K1 A): a chip of the filter bar and a shelf.
export const SECTORS: readonly string[] = [
    'Dev',
    'Design',
    'Video',
    'Finance',
    'Support',
    'Sales',
    'Research',
    'Ops',
];

// value: the most cards a shelf is said to span, the grid's narrowest count of columns at its widest.
const WIDEST_SHELF = 3;

export function sectorOf(entry: LibraryEntry): string | undefined {
    return servedOf(entry.tags)?.find((tag) => SECTORS.includes(tag));
}

export function freeTags(entry: LibraryEntry): readonly string[] {
    return (servedOf(entry.tags) ?? []).filter((tag) => !SECTORS.includes(tag));
}

// value: under a "Jobs" heading the job is the name: "Software developer", not "Software developer's computer".
export function jobName(name: string): string {
    return name.replace(/(?:['’]s)? computer$/u, '');
}

export type Filter = { readonly q: string; readonly sector: string; readonly tag: string };

export function filterOf(query: Query): Filter {
    return { q: query.q ?? '', sector: query.sector ?? '', tag: query.tag ?? '' };
}

export const filtered = (filter: Filter): boolean =>
    filter.q !== '' || filter.sector !== '' || filter.tag !== '';

// invariant: a sector and a tag both filter, the search reads the name, the sentence and every tag.
export function matching(filter: Filter): (entry: LibraryEntry) => boolean {
    const words = filter.q.toLowerCase();
    return (entry) => {
        const tags = servedOf(entry.tags) ?? [];
        return (
            (filter.sector === '' || sectorOf(entry) === filter.sector) &&
            (filter.tag === '' || tags.includes(filter.tag)) &&
            (words === '' ||
                `${entry.name} ${identity(entry).title} ${entry.sentence} ${tags.join(' ')}`
                    .toLowerCase()
                    .includes(words))
        );
    };
}

export type Shelf = {
    readonly entries: readonly LibraryEntry[];
    readonly sector?: string;
    readonly span: number;
};

// value: how the gallery is laid out: shelves when nothing is filtered, one grid when a filter is on, one "All" grid
// value: when the source serves no sector nor proof, and the empty state when nothing matches.
export type Gallery =
    | {
          readonly count: number;
          readonly kind: 'shelves';
          readonly shelves: readonly Shelf[];
          readonly yours: readonly LibraryEntry[];
      }
    | { readonly entries: readonly LibraryEntry[]; readonly kind: 'all' }
    | {
          readonly jobs: readonly LibraryEntry[];
          readonly kind: 'filtered';
          readonly title: string;
          readonly yours: readonly LibraryEntry[];
      }
    | { readonly kind: 'empty' };

const proofOf = (entry: LibraryEntry): string | undefined => servedOf(entry.proof);

// invariant: nothing filtered, the proven jobs come first on their own full-width shelf, then one shelf per sector of
// the previews, the largest first and the sectors' own order between equals, so that the grid packs them side by side.
function shelvesOf(jobs: readonly LibraryEntry[]): readonly Shelf[] {
    const proven = jobs.filter((entry) => proofOf(entry) === 'proven');
    const sectors = SECTORS.map((sector) => ({
        entries: jobs.filter((entry) => proofOf(entry) !== 'proven' && sectorOf(entry) === sector),
        sector,
    }))
        .filter((shelf) => shelf.entries.length > 0)
        .toSorted((a, b) => b.entries.length - a.entries.length);
    return [
        ...(proven.length > 0
            ? [{ entries: proven, span: Math.min(proven.length, WIDEST_SHELF) }]
            : []),
        ...sectors.map((shelf) => ({
            ...shelf,
            span: Math.min(shelf.entries.length, WIDEST_SHELF),
        })),
    ];
}

const rank = (entry: LibraryEntry): number => (proofOf(entry) === 'proven' ? 1 : 0);

const KINDS = ['machinefile', 'plugin', 'template', 'pack', 'image'];

const order = (entry: LibraryEntry): number => {
    const at = KINDS.indexOf(entry.kind);
    return at === -1 ? KINDS.length - 1.5 : at;
};

export function ordered(entries: readonly LibraryEntry[]): readonly LibraryEntry[] {
    return entries.toSorted(
        (a, b) =>
            order(a) - order(b) ||
            rank(b) - rank(a) ||
            Number(b.source === 'spwn') - Number(a.source === 'spwn') ||
            a.source.localeCompare(b.source),
    );
}

export function shelfOf(entry: LibraryEntry): string {
    const title =
        entry.kind === 'machinefile'
            ? 'Machinefiles'
            : `${entry.kind.charAt(0).toUpperCase() + entry.kind.slice(1)}s`;
    return entry.kind === 'machinefile'
        ? `Jobs · Machinefiles from ${entry.source}`
        : `${title} · ${entry.source}`;
}

export function galleryOf(entries: readonly LibraryEntry[], filter: Filter): Gallery {
    if (entries.every((entry) => servedOf(entry.shipped) === undefined)) {
        const all = entries.filter(matching(filter));
        return all.length > 0 ? { entries: ordered(all), kind: 'all' } : { kind: 'empty' };
    }
    const match = matching(filter);
    const jobs = entries.filter((entry) => servedOf(entry.shipped) === true && match(entry));
    const yours = entries.filter((entry) => servedOf(entry.shipped) === false && match(entry));
    if (jobs.length === 0 && yours.length === 0) {
        return { kind: 'empty' };
    }
    if (filtered(filter)) {
        const named = filter.sector === '' ? filter.tag : filter.sector;
        return {
            jobs: jobs.toSorted((a, b) => rank(b) - rank(a)),
            kind: 'filtered',
            title: named === '' ? 'Jobs' : `${named} · ${String(jobs.length)}`,
            yours,
        };
    }
    return { count: jobs.length, kind: 'shelves', shelves: shelvesOf(jobs), yours };
}
