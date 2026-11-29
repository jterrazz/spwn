import type { PageRead } from '../page/document.ts';

/**
 * What the engine says of itself, as the desktop needs it: one state of a closed list, each with the facts the
 * engine gave and no sentence. `absent` carries where nobody answered, when the app knows it; `judging` is an
 * engine that answers and has not said yet whether the app can read it; `incompatible` carries which side is the
 * older and `reads`, the revision of the engine's state this build reads.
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
    | { readonly state: 'judging' }
    | { readonly state: 'running'; readonly version: string }
    | { readonly state: 'stopped' };

/** The three spaces of the program, in the order the desktop shows them. */
export type Space = 'agent' | 'machine' | 'os';

/**
 * One entry of a navigation tree: the page it opens, its label, and its mark, the name of an icon or, for an entry
 * `nested` under the one above it, the name of a data colour. A `note` is a count or a size said at the end of its row, `urgent` when it waits for the
 * owner.
 */
export type NavigationEntry = {
    readonly label: string;
    readonly mark: string;
    readonly nested: boolean;
    readonly note?: { readonly text: string; readonly urgent: boolean };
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

/** The navigation of the program: the tree of each space, as the engine gives it. */
export type Navigation = Readonly<Record<Space, readonly NavigationGroup[]>>;

/**
 * The engine the desktop asks: it is followed, and says its line again each time it changes; its navigation is
 * followed the same way, said once at first and again each time a machine comes or goes; a page is read by the
 * name its entry opens, answered once at first, before `read` returns, and again each time what it holds changes.
 * Reading asks the engine for nothing it would do: no page is a gesture. A button a document declares is handed
 * back by its `intent`, and the engine answers in one sentence what it made of it.
 */
export type Engine = {
    readonly follow: (heard: (line: EngineLine) => void) => () => void;
    readonly intend: (intent: string) => string;
    readonly navigate: (heard: (navigation: Navigation) => void) => () => void;
    readonly read: (page: string, heard: (read: PageRead) => void) => () => void;
};
