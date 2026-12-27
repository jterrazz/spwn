import type { Stamp } from './blocks.ts';
import type { Action, Quantity } from './values.ts';

/** A count or a size said at the end of an entry's row, as a number in its unit, `urgent` when it waits for the owner. */
export type NavigationNote = {
    readonly amount: Quantity;
    readonly urgent: boolean;
};

/**
 * One entry of a navigation tree, as `packages/core/kernel/page` writes it, key for key: the page it opens, by name, its
 * label, its mark, and its `note`.
 */
export type NavigationEntry = {
    readonly label: string;
    readonly mark: string;
    readonly nested: boolean;
    readonly note?: NavigationNote;
    readonly page: string;
};

/**
 * Why a group lists nothing: the refusal of who was asked, or nothing while it has not answered yet; and the button
 * that would change it, when the engine knows one.
 */
export type NavigationUnread = {
    readonly remedy?: Action;
    readonly why?: string;
};

/** A group of entries; one that was not read lists nothing and says so. */
export type NavigationGroup = {
    readonly entries: readonly NavigationEntry[];
    readonly title?: string;
    readonly unread?: NavigationUnread;
};

/** The way out of the tree of a place: the page of its space it goes back to, and the words that say so. */
export type NavigationBack = {
    readonly label: string;
    readonly page: string;
};

/**
 * A place that has a tree of its own, drawn in place of the tree of its space while one of its pages is open: the
 * `entry` that opens it, the state it is in, its `groups`, each page named under its own, and the way `back`.
 */
export type NavigationPlace = {
    readonly back: NavigationBack;
    readonly badge?: Stamp;
    readonly entry: NavigationEntry;
    readonly groups: readonly NavigationGroup[];
};

/** The inbox: what `needs` the owner, then what `waits` on someone else, each by the page that answers it. */
export type NavigationInbox = {
    readonly needs: readonly NavigationEntry[];
    readonly waits: readonly NavigationEntry[];
};

/** How many things wait for the owner outside any space: in the inbox, and in Settings. */
export type NavigationWaiting = {
    readonly inbox: number;
    readonly settings: number;
};

/**
 * The navigation of the program: the tree of each space it names, the inbox, the places, and what waits outside them.
 * The API names the Machine space alone; a face that draws more spaces names them itself.
 */
export type Navigation<Spaces extends string = 'machine'> = Readonly<
    Record<Spaces, readonly NavigationGroup[]>
> & {
    readonly inbox?: NavigationInbox;
    readonly places?: readonly NavigationPlace[];
    readonly waiting?: NavigationWaiting;
};

/** What a page reads in one line where it is not open: what was read, and the state it says, when it says one. */
export type PageLine = {
    readonly says: string;
    readonly state?: Stamp;
};

/**
 * One page a face can read, as `pages.list` lists it: the name an entry of the tree opens, the line it reads where it
 * is not open, when it reads one, and its title.
 */
export type ListedPage = {
    readonly page: string;
    readonly reading?: PageLine;
    readonly title: string;
};

/**
 * What a page is read under: the id of the `span`, of the `scope` and of the tab its document offers, when one is
 * picked; what is `sought` in its tree of files; and the folder of it last `unfolded`.
 */
export type Asked = {
    readonly scope?: string;
    readonly sought?: string;
    readonly span?: string;
    readonly tabs?: string;
    readonly unfolded?: string;
};
