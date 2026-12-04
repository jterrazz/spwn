import type {
    Navigation,
    NavigationEntry,
    NavigationPlace,
    PageRead,
} from '@spwn/core/extension/display';

import type { Space } from '../gateway/engine.ts';

/** The three spaces, in the order of the switch. */
export const SPACES: readonly Space[] = ['machine', 'agent', 'os'];

/** The widths of the bar, in pixels: what it snaps to, its bounds, and the width under which it collapses. */
export const BAR = { collapse: 200, initial: 256, max: 360, min: 248, snap: 4 } as const;

/** The pages that belong to no space: the two of the foot, and the Guide. */
export const AROUND = {
    devices: 'around/devices',
    guide: 'around/guide',
    images: 'around/images',
    settings: 'around/settings',
} as const;

/**
 * Where the desktop is: the space shown, the page open, the last page of each space, the pages gone through, and
 * the bar, its width and whether it is collapsed.
 */
export type Navigated = {
    readonly ahead: readonly string[];
    readonly collapsed: boolean;
    readonly last: Readonly<Partial<Record<Space, string>>>;
    readonly page: string;
    readonly past: readonly string[];
    readonly space: Space;
    readonly width: number;
};

/** The first page of a space. */
export function first(space: Space): string {
    return `${space}/overview`;
}

/** Whether a page is drawn over the one it was opened from, which stays behind it: the Guide and each of its steps. */
export function over(page: string): boolean {
    return page === AROUND.guide || page.startsWith(`${AROUND.guide}/`);
}

/** The page that stays drawn behind one drawn over it: the last one left that is not, or the first of the space. */
export function beneath(state: Navigated): string {
    return state.past.findLast((page) => !over(page)) ?? first(state.space);
}

/** The desktop as it first opens. */
export const START: Navigated = {
    ahead: [],
    collapsed: false,
    last: {},
    page: first('machine'),
    past: [],
    space: 'machine',
    width: BAR.initial,
};

/** The space a page belongs to, when it belongs to one. */
export function spaceOf(page: string): Space | undefined {
    return SPACES.find((space) => page.startsWith(`${space}/`));
}

function shown(state: Navigated, page: string): Navigated {
    const space = spaceOf(page);
    if (space === undefined) {
        return { ...state, page };
    }
    return { ...state, last: { ...state.last, [space]: page }, page, space };
}

/** A page opened: the one left is kept behind, and nothing is ahead any more. */
export function opened(state: Navigated, page: string): Navigated {
    if (page === state.page) {
        return state;
    }
    return shown({ ...state, ahead: [], past: [...state.past, state.page] }, page);
}

/** A space switched to: it opens on the page it was left on, or on its first. */
export function switched(state: Navigated, space: Space): Navigated {
    if (space === state.space && spaceOf(state.page) === space) {
        return state;
    }
    return opened(state, state.last[space] ?? first(space));
}

/** One page back. */
export function back(state: Navigated): Navigated {
    const page = state.past.at(-1);
    if (page === undefined) {
        return state;
    }
    return shown(
        { ...state, ahead: [state.page, ...state.ahead], past: state.past.slice(0, -1) },
        page,
    );
}

/** One page forward again. */
export function forward(state: Navigated): Navigated {
    const [page, ...ahead] = state.ahead;
    if (page === undefined) {
        return state;
    }
    return shown({ ...state, ahead, past: [...state.past, state.page] }, page);
}

/** The edge of the bar dragged to a place: under the collapse width it collapses, else it snaps within its bounds. */
export function dragged(state: Navigated, at: number): Navigated {
    if (at < BAR.collapse) {
        return { ...state, collapsed: true };
    }
    const snapped = Math.round(at / BAR.snap) * BAR.snap;
    return { ...state, collapsed: false, width: Math.min(BAR.max, Math.max(BAR.min, snapped)) };
}

/** The bar collapsed, or expanded back to the width it had. */
export function toggled(state: Navigated): Navigated {
    return { ...state, collapsed: !state.collapsed };
}

/** What the desktop keeps between two launches, as text: the bar, the space, the page and each space's last. */
export function kept(state: Navigated): string {
    return JSON.stringify({
        collapsed: state.collapsed,
        last: state.last,
        page: state.page,
        space: state.space,
        width: state.width,
    });
}

function read(text: string | undefined): Record<string, unknown> {
    try {
        const value: unknown = JSON.parse(text ?? '');
        return typeof value === 'object' && value !== null ? { ...value } : {};
    } catch {
        return {};
    }
}

/** The desktop as it was kept: each part read on its own, and one that cannot be read is as at first. */
export function restored(text: string | undefined): Navigated {
    const held = read(text);
    const lasts = Object.entries(read(JSON.stringify(held.last)));
    const last = Object.fromEntries(
        lasts.filter(
            (entry): entry is [Space, string] =>
                typeof entry[1] === 'string' && spaceOf(entry[1]) === entry[0],
        ),
    );
    const space = SPACES.find((known) => known === held.space) ?? START.space;
    const page = typeof held.page === 'string' && held.page !== '' ? held.page : first(space);
    const sized = dragged(START, typeof held.width === 'number' ? held.width : BAR.initial);
    return {
        ...START,
        collapsed: held.collapsed === true,
        last,
        page,
        space: spaceOf(page) ?? space,
        width: sized.collapsed ? BAR.initial : sized.width,
    };
}

/** The two pages the foot opens, in the order their buttons are drawn: Devices, and the first page of Settings. */
export const FOOT: readonly NavigationEntry[] = [
    { label: 'Devices', mark: 'phone', nested: false, page: AROUND.devices },
    { label: 'Permissions', mark: 'sliders', nested: false, page: AROUND.settings },
];

// value: the page that explains, which a page with nothing yet opens and no entry of the bar does.
const GUIDE: NavigationEntry = { label: 'Guide', mark: 'book', nested: false, page: AROUND.guide };

// invariant: a page of the foot cut in tabs is named by the tab picked, in its head and in the top bar, so Settings'
// invariant: Hypervisor is never said Permissions (QA-REAL's finding 5); a page of a space keeps its entry's name.
/** The entry a page is headed by, named by the tab its read picked when it is a page of the foot. */
export function headedAs(
    entry: NavigationEntry | undefined,
    page: string,
    answer: PageRead | undefined,
): NavigationEntry | undefined {
    const tabs = answer !== undefined && 'document' in answer ? answer.document?.tabs : undefined;
    const tab = tabs?.options.find((option) => option.id === tabs.picked);
    if (entry === undefined || spaceOf(page) !== undefined || tab === undefined) {
        return entry;
    }
    return { ...entry, label: tab.label };
}

/** The place a page is in, when it is the first page of one or a page under it. */
export function placed(navigation: Navigation<Space>, page: string): NavigationPlace | undefined {
    return (navigation.places ?? []).find(
        (place) => page === place.entry.page || page.startsWith(`${place.entry.page}/`),
    );
}

// invariant: a page is opened by the entry that names it, in the foot, in a tree of a space or in the tree of a
// invariant: place; a page no entry names is under the entry of the nearest page above it, so a file of a tree of
// invariant: files is under the entry that opens that tree.
/** The entry a page is opened by or is under, in the foot or in a navigation; none when nothing opens it. */
export function entered(navigation: Navigation<Space>, page: string): NavigationEntry | undefined {
    const entries = [
        ...FOOT,
        GUIDE,
        ...SPACES.flatMap((space) => navigation[space]).flatMap((group) => group.entries),
        ...(navigation.places ?? [])
            .flatMap((place) => place.groups)
            .flatMap((group) => group.entries),
    ];
    let under = page;
    while (under !== '') {
        const at = under;
        const found = entries.find((entry) => entry.page === at);
        if (found !== undefined) {
            return found;
        }
        under = under.slice(0, Math.max(0, under.lastIndexOf('/')));
    }
    return undefined;
}

/** A page Find lists: the entry that opens it, and the space it is in, none for a page of the foot. */
export type Sought = { readonly entry: NavigationEntry; readonly space: Space | undefined };

// value: how many pages Find lists at most.
const SOUGHT = 8;

// invariant: Find lists the pages the trees of the three spaces open, Macs and machines included, then the pages of
// invariant: the foot, each once, in that order, whose name holds what is typed whatever its case; nothing typed
// invariant: lists the first of them.
/** What Find lists for what is typed. */
export function sought(navigation: Navigation<Space>, typed: string): Sought[] {
    const asked = typed.trim().toLowerCase();
    const every: Sought[] = [
        ...SPACES.flatMap((space) =>
            navigation[space].flatMap((group) => group.entries).map((entry) => ({ entry, space })),
        ),
        ...FOOT.map((entry) => ({ entry, space: undefined })),
    ];
    return every
        .filter(
            ({ entry }, at) => every.findIndex((known) => known.entry.page === entry.page) === at,
        )
        .filter(({ entry }) => entry.label.toLowerCase().includes(asked))
        .slice(0, SOUGHT);
}
