import type { Action, Aside, Cell, Quantity, Reading, Series, Tone } from './value.ts';

/**
 * One tile, a summary in one glance: its `title`, what it `reads`, one `line`, the rest of what was said, and its
 * `series`, the reading over time, when the engine gives one.
 */
export type Tile = {
    readonly line: string;
    readonly reads: Reading;
    readonly series: Series | undefined;
    readonly title: string;
};

/** One brief: a title and the few words said of it, where a tile would be too much. */
export type Brief = {
    readonly says: string;
    readonly title: string;
};

/**
 * What a card shows of the thing it stands for, in a well: its `series` over a `span` of seconds, under the name of
 * what is `measured`; the `screen` it showed last, `at` an instant; or, at `rest`, the `state` it is in since an
 * instant and what the engine `says` of it. A screen is never the picture itself: the desktop draws its place.
 */
export type Preview =
    | {
          readonly at: string;
          readonly kind: 'rest';
          readonly says: string;
          readonly state: string;
      }
    | { readonly at: string; readonly kind: 'screen' }
    | {
          readonly kind: 'series';
          readonly measured: string;
          readonly series: Series;
          readonly span: number;
      };

/**
 * One card, a thing by its name: its `mark` as an entry of the navigation carries it, its `label`, one `line` said
 * of it, a `badge` when it has a state, a `preview`, a few `figures` each under its title, the page it `opens` when
 * pressed, and what is said at its end, `trailing`, of where a press leads.
 */
export type Card = {
    readonly badge?: { readonly text: string; readonly tone: Tone };
    readonly figures?: readonly { readonly reads: Reading; readonly title: string }[];
    readonly label: string;
    readonly line: string;
    readonly mark: string;
    readonly nested: boolean;
    readonly opens?: string;
    readonly preview?: Preview;
    readonly trailing?: string;
};

/**
 * One line of a file or of what differs in one, as it is written: `added` when the line is not in the file,
 * `changed` when it differs from it, `plain` otherwise.
 */
export type Written = {
    readonly change: 'added' | 'changed' | 'plain';
    readonly text: string;
};

/**
 * One part of a line of what a thing holds: a `chip`, another thing by its name, with its mark when it is said for
 * itself and none when it is `quiet`, said as a member, and the page it `opens`; or a `word` between two.
 */
export type Part =
    | {
          readonly kind: 'chip';
          readonly label: string;
          readonly mark: string;
          readonly opens?: string;
          readonly quiet: boolean;
      }
    | { readonly kind: 'word'; readonly text: string };

/**
 * One row of a tree of files: its `id`, which a press sends; how `deep` it is, a source at 0, a folder at 1, a file
 * at 2; its `label` and the `small` words beside it; the `page` a source or a file opens; whether a folder is
 * `unfolded`; whether it is the `current` one; and its `note`, urgent when it waits for the owner.
 */
export type Twig = {
    readonly current: boolean;
    readonly deep: 0 | 1 | 2;
    readonly id: string;
    readonly label: string;
    readonly note?: { readonly amount: Quantity; readonly urgent: boolean };
    readonly page?: string;
    readonly small?: string;
    readonly unfolded?: boolean;
};

/**
 * What stands beside a tree: the thing open in it, with a head of its own, its mark, its `label`, a `badge`, one
 * sentence and its buttons, over its own blocks.
 */
export type Panel = {
    readonly actions: readonly Action[];
    readonly badge?: { readonly text: string; readonly tone: Tone };
    readonly blocks: readonly Block[];
    readonly label: string;
    readonly mark: string;
    readonly says: string;
};

/**
 * One step of a walk through a few things in order: its `label`, the page it `opens`, whether it is the `current`
 * one, and the `tone` it was left in once it is behind, none while it is ahead.
 */
export type Step = {
    readonly current: boolean;
    readonly label: string;
    readonly opens: string;
    readonly tone: Tone | undefined;
};

/**
 * The step a walk is on: its `label`; what is `needed` of it, in a few words, when something is; what it `says`,
 * then the `detail` of it; the `badge` of its state, or the `field` it has typed, whose text a call of the step
 * carries as the `argument` named; and its buttons, the first the one that leads.
 */
export type Stepped = {
    readonly actions: readonly Action[];
    readonly badge?: { readonly text: string; readonly tone: Tone };
    readonly detail: string;
    readonly field?: { readonly argument: string; readonly label: string; readonly text: string };
    readonly label: string;
    readonly needed: string;
    readonly says: string;
};

/**
 * One block of a page, of a closed list: `steps`, a walk under its `title`, the step it is `on` beside the list of
 * all of them, over what its `foot` says of the whole; a `notice`, one thing said above the rest, with the action that answers
 * it; `tiles`, a row of figures; `briefs`, one compact line of what carries no figure, which says `none` when it
 * holds no brief; a `table` under its title, which says `none` when it has no row; `cards`, so many `across` a
 * line; `facts`, each a label and what is read of it; `code`, the lines of a file; `holds`, the lines of what a
 * thing is made of; `words`, one quiet paragraph; a `split`, its `main` blocks beside its `side` ones; and a
 * `browser`, a tree of files under what is `sought` in it, beside the one open, which says `none` when no row is
 * left. A block with a title may say an `aside` at the end of it.
 */
export type Block =
    | {
          readonly across: 1 | 2 | 3;
          readonly aside?: Aside;
          readonly cards: readonly Card[];
          readonly kind: 'cards';
          readonly title: string;
      }
    | {
          readonly action?: Action;
          readonly detail: string;
          readonly kind: 'notice';
          readonly title: string;
          readonly tone: Tone;
      }
    | {
          readonly aside?: Aside;
          readonly columns: readonly string[];
          readonly kind: 'table';
          readonly none: string;
          readonly rows: readonly (readonly Cell[])[];
          readonly title: string;
      }
    | {
          readonly aside?: Aside;
          readonly kind: 'code';
          readonly lines: readonly Written[];
          readonly title: string;
      }
    | {
          readonly aside?: Aside;
          readonly kind: 'holds';
          readonly rows: readonly { readonly label: string; readonly parts: readonly Part[] }[];
          readonly title: string;
      }
    | {
          readonly aside?: Aside;
          readonly kind: 'words';
          readonly text: string;
          readonly title: string;
      }
    | {
          readonly beside: Panel;
          readonly kind: 'browser';
          readonly none: string;
          readonly rows: readonly Twig[];
          readonly sought: { readonly label: string; readonly text: string };
      }
    | { readonly briefs: readonly Brief[]; readonly kind: 'briefs'; readonly none: string }
    | {
          readonly facts: readonly { readonly label: string; readonly value: Cell }[];
          readonly kind: 'facts';
          readonly title: string;
      }
    | {
          readonly foot: string;
          readonly kind: 'steps';
          readonly on: Stepped;
          readonly steps: readonly Step[];
          readonly title: string;
      }
    | { readonly kind: 'split'; readonly main: readonly Block[]; readonly side: readonly Block[] }
    | { readonly kind: 'tiles'; readonly tiles: readonly Tile[] };
