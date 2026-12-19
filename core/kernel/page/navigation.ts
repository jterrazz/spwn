import { soundButton } from './button.ts';
import type { Button } from './button.ts';
import type { Stamp } from './cards.ts';
import { firstOf, wired } from './fields.ts';
import type { Init } from './fields.ts';
import type { Quantity } from './quantity.ts';

// value: the space every machine is listed in.
export const machines = 'machine';

// value: the scope of a page read over every machine that holds them all.
export const everywhere = 'all';

// invariant: a machine is named as a place of the tree once, here: `machine/<machine>`, the page its entry opens.
export function machinePlace(machine: string): string {
    return `${machines}/${machine}`;
}

// value: how a machine is marked where it is named, in a tree or a table: the name of its mark and whether it is nested
// under the one above it.
export type Marked = { readonly mark: string; readonly nested: boolean };

// value: a Mac, by the icon the window draws a Mac by, flat.
export const macMarked: Marked = { mark: 'mac', nested: false };

// value: the data colours a machine a Mac runs is known by, in the window's order of its data colours.
const machineColours = ['blue', 'purple', 'teal', 'indigo', 'pink', 'sky', 'lilac', 'slate'];

// invariant: the machine at `at` among those a Mac runs is the dot of the colour at `at`, cycling, nested (D23).
export function machineMarked(at: number): Marked {
    return { mark: machineColours[at % machineColours.length] ?? 'blue', nested: true };
}

// value: a count or a size said at the end of an entry's row, as a number in its unit, urgent when it waits for the
// owner.
export type Note = { readonly amount: Quantity; readonly urgent: boolean };

// value: one entry of a tree: the page it opens, by name and never by route, the label it is read by, and its mark,
// the name of an icon or, for an entry nested under the one above it, the name of a data colour.
export type Entry = {
    readonly label: string;
    readonly mark: string;
    readonly nested: boolean;
    readonly note?: Note | undefined;
    readonly page: string;
};

// value: why a group lists nothing: the refusal of who was asked, or nothing while it has not answered yet; and the
// button that would change that when the engine knows one.
export type Unread = { readonly remedy?: Button | undefined; readonly why?: string | undefined };

// value: a group of entries, under its title when it has one. A group that was not read lists nothing and says so:
// the tree never waits on what is far.
export type Group = {
    readonly entries: readonly Entry[];
    readonly title?: string | undefined;
    readonly unread?: undefined | Unread;
};

// value: how many things wait for the owner outside any space.
export type Waiting = { readonly inbox: number; readonly settings: number };

// value: the way out of the tree of a place: the page of its space it goes back to, and the words that say so.
export type Back = { readonly label: string; readonly page: string };

// value: a place that has a tree of its own, drawn in place of the tree of its space while one of its pages is open:
// the entry that opens it, the state it is in, its groups, and the way back. The page of every entry of its groups is
// named under the page of its own entry.
export type Place = {
    readonly back: Back;
    readonly badge?: Stamp | undefined;
    readonly entry: Entry;
    readonly groups: readonly Group[];
};

// value: the inbox: what needs the owner, then what waits on someone else, each an entry that opens the page that
// answers it.
export type Inbox = { readonly needs: readonly Entry[]; readonly waits: readonly Entry[] };

// value: the navigation of the program: the tree of each of the three spaces, the inbox, the places that have a tree
// of their own, and what waits outside them.
export type Navigation = {
    readonly agent: readonly Group[];
    readonly inbox?: Inbox | undefined;
    readonly machine: readonly Group[];
    readonly os: readonly Group[];
    readonly places?: readonly Place[] | undefined;
    readonly waiting?: undefined | Waiting;
};

// value: what a page reads in one line where it is not open: what was read, and the state it says, when it says one.
export type Line = { readonly says: string; readonly state?: Stamp | undefined };

// value: one page a face can read, as `pages.list` lists it: the name an entry of the tree opens, the line it reads
// where it is not open, when it reads one, and its title.
export type Listed = {
    readonly page: string;
    readonly reading?: Line | undefined;
    readonly title: string;
};

export function note(given: Init<Note, 'amount'>): Note {
    return wired({ urgent: false, ...given });
}

export function entry(given: Init<Entry> = {}): Entry {
    return wired({ label: '', mark: '', nested: false, page: '', ...given });
}

export function unread(given: Init<Unread> = {}): Unread {
    return wired({ ...given }, ['why']);
}

export function group(given: Init<Group> = {}): Group {
    return wired({ entries: [], ...given }, ['title']);
}

export function waiting(given: Init<Waiting> = {}): Waiting {
    return wired({ inbox: 0, settings: 0, ...given });
}

export function back(given: Init<Back> = {}): Back {
    return wired({ label: '', page: '', ...given });
}

export function place(given: Init<Place> = {}): Place {
    return wired({ back: back(), entry: entry(), groups: [], ...given });
}

export function inbox(given: Init<Inbox> = {}): Inbox {
    return wired({ needs: [], waits: [], ...given });
}

export function navigation(given: Init<Navigation> = {}): Navigation {
    return wired({ agent: [], machine: [], os: [], ...given }, ['places']);
}

export function line(given: Init<Line> = {}): Line {
    return wired({ says: '', ...given });
}

export function listed(given: Init<Listed> = {}): Listed {
    return wired({ page: '', title: '', ...given });
}

function whole(held: Entry): boolean {
    return held.label !== '' && held.mark !== '' && held.page !== '';
}

function soundEntry(where: string, at: number, under: string, held: Entry): string {
    if (!whole(held)) {
        return `an entry of group ${at + 1} of ${where} has no label, no mark or opens no page`;
    }
    return under !== '' && held.page !== under && !held.page.startsWith(`${under}/`)
        ? `the entry ${held.page} of ${where} is not named under ${under}`
        : '';
}

function soundGroup(where: string, under: string, held: Group, at: number): string {
    if (held.unread !== undefined && held.entries.length > 0) {
        return `group ${at + 1} of ${where} was not read, and lists entries`;
    }
    const remedy = held.unread?.remedy;
    if (remedy !== undefined && soundButton(remedy) !== '') {
        return `the remedy of group ${at + 1} of ${where}: ${soundButton(remedy)}`;
    }
    return firstOf(held.entries.map((one) => soundEntry(where, at, under, one)));
}

function soundGroups(where: string, groups: readonly Group[], under: string): string {
    return firstOf(groups.map((one, at) => soundGroup(where, under, one, at)));
}

function soundPlace(held: Place): string {
    if (!whole(held.entry)) {
        return 'a place has an entry with no label, no mark or no page';
    }
    if (held.back.label === '' || held.back.page === '') {
        return `the place ${held.entry.page} does not say its way back`;
    }
    return soundGroups(`the place ${held.entry.page}`, held.groups, held.entry.page);
}

// invariant: a navigation is sound before it is sent: every entry has a label, a mark and the page it opens, a group
// that was not read lists nothing, a place says its way back and names its pages under its own, or its own page, and
// every entry of the inbox opens a page.
export function soundNavigation(held: Navigation): string {
    const said = firstOf([
        soundGroups('the space agent', held.agent, ''),
        soundGroups('the space machine', held.machine, ''),
        soundGroups('the space os', held.os, ''),
    ]);
    const entries = [...(held.inbox?.needs ?? []), ...(held.inbox?.waits ?? [])];
    if (said !== '') {
        return said;
    }
    if (entries.some((one) => !whole(one))) {
        return 'an entry of the inbox has no label, no mark or opens no page';
    }
    return firstOf((held.places ?? []).map((one) => soundPlace(one)));
}
