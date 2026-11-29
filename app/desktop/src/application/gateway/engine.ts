import type { Outcome, PageRead, Quantity, Tone } from '../page/document.ts';

/**
 * What the engine says of itself, as the desktop needs it: one state of a closed list, each with the facts the
 * engine gave and no sentence. `absent` carries where nobody answered, when the app knows it; `judging` is an
 * engine that answers and has not said yet whether the app can read it; `incompatible` carries which side is the
 * older and `reads`, the revision of the engine's state this build reads; `demo` is no engine at all, a world
 * written for a demonstration, which the window says so nothing of it is taken for a real Mac.
 */
export type EngineLine =
    | { readonly at: string | undefined; readonly state: 'absent' }
    | {
          readonly older: 'desktop' | 'engine';
          readonly reads: number;
          readonly state: 'incompatible';
      }
    | { readonly said: string; readonly state: 'unread' }
    | { readonly state: 'connecting' }
    | { readonly state: 'demo' }
    | { readonly state: 'judging' }
    | { readonly state: 'running'; readonly version: string }
    | { readonly state: 'stopped' };

/** The three spaces of the program, in the order the desktop shows them. */
export type Space = 'agent' | 'machine' | 'os';

/**
 * One entry of a navigation tree: the page it opens, its label, and its mark, the name of an icon or, for an entry
 * `nested` under the one above it, the name of a data colour. A `note` is a count or a size said at the end of its
 * row, as a number in its unit, `urgent` when it waits for the owner.
 */
export type NavigationEntry = {
    readonly label: string;
    readonly mark: string;
    readonly nested: boolean;
    readonly note?: { readonly amount: Quantity; readonly urgent: boolean };
    readonly page: string;
};

/**
 * A group of entries, under its title when it has one. A group the engine has not read is `unread` and lists
 * nothing: `why` is the engine's refusal, or none while the engine has not answered yet.
 */
export type NavigationGroup = {
    readonly entries: readonly NavigationEntry[];
    readonly title: string | undefined;
    readonly unread: undefined | { readonly why: string | undefined };
};

/**
 * A place that has a tree of its own, drawn in place of the tree of its space while one of its pages is open: the
 * `entry` that opens it, which is its first page, the state it is in as a `badge`, its `groups`, and the way
 * `back` to the tree of its space.
 */
export type NavigationPlace = {
    readonly back: { readonly label: string; readonly page: string };
    readonly badge: undefined | { readonly text: string; readonly tone: Tone };
    readonly entry: NavigationEntry;
    readonly groups: readonly NavigationGroup[];
};

/**
 * The navigation of the program: the tree of each space, as the engine gives it; the `places` that have a tree of
 * their own; how many things are `waiting` for the owner outside any space, in the inbox and in Settings, when the
 * engine counts them; and the `inbox`, what `needs` the owner then what `waits`, each by the page that answers it.
 */
export type Navigation = Readonly<Record<Space, readonly NavigationGroup[]>> & {
    readonly inbox?: {
        readonly needs: readonly NavigationEntry[];
        readonly waits: readonly NavigationEntry[];
    };
    readonly places?: readonly NavigationPlace[];
    readonly waiting?: { readonly inbox: number; readonly settings: number };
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

/**
 * What the owner answered before a call was made: nothing was asked; `yes`; or the `name` typed, which the engine
 * holds against the name of what the call is made on.
 */
export type Confirmed =
    | { readonly kind: 'name'; readonly name: string }
    | { readonly kind: 'none' }
    | { readonly kind: 'yes' };

/**
 * One call of the program, as its command line names it, `machines.create`: what it is made on as `target`, its
 * `arguments`, each by the name of its option, and what the owner `confirmed` first.
 */
export type Call = {
    readonly arguments: Readonly<Record<string, string>>;
    readonly call: string;
    readonly confirmed: Confirmed;
    readonly target: string | undefined;
};

/**
 * The engine the desktop asks: it is followed, and says its line again each time it changes; its navigation is
 * followed the same way, said once at first and again each time a machine comes or goes; a page is read by the
 * name its entry opens and under what is `asked` of it, answered once at first, before `read` returns, and again
 * each time what it holds changes. Reading asks the engine for nothing it would do: no page is a gesture. A call a
 * document declares is made by `act`, which answers later what it became, and never throws.
 */
export type Engine = {
    readonly act: (call: Call) => Promise<Outcome>;
    readonly follow: (heard: (line: EngineLine) => void) => () => void;
    readonly navigate: (heard: (navigation: Navigation) => void) => () => void;
    readonly read: (page: string, asked: Asked, heard: (read: PageRead) => void) => () => void;
};

/**
 * What an extension of the program contributes to the desktop, as the list of the program gives it: its `name`,
 * whether it is an `outline`, the `space` it adds to, the `title` its entry is read by, and the names of the
 * `checks`, the `glances` and the `histories` it declares, which an engine answers. Its page is named
 * `<space>/<name>`.
 */
export type Contribution = {
    readonly checks: readonly string[];
    readonly glances: readonly string[];
    readonly histories: readonly string[];
    readonly name: string;
    readonly outline: boolean;
    readonly space: Space;
    readonly title: string;
};
