import type { Action, Brief, Cell, Quantity, Reading, Series, Tile, Tone } from './value.ts';

/** What is said at the end of a title: a badge, or text. */
export type Aside =
    | { readonly kind: 'badge'; readonly text: string; readonly tone: Tone }
    | { readonly kind: 'text'; readonly quiet: boolean; readonly text: string };

/** Words under a tone, where no kind is said. */
export type Stamp = { readonly text: string; readonly tone: Tone };

/** What a card shows of the thing it stands for. */
export type Preview =
    | { readonly at: string; readonly kind: 'rest'; readonly says: string; readonly state: string }
    | { readonly at: string; readonly kind: 'screen' }
    | {
          readonly kind: 'series';
          readonly measured: string;
          readonly series: Series;
          readonly span: number;
      };

/** A switch at the end of a card: whether its thing is on, and the call a press makes to turn it the other way. */
export type Toggle = { readonly action: Action; readonly on: boolean };

/** One card, a thing by its name. */
export type Card = {
    readonly badge?: Stamp;
    readonly figures?: readonly { readonly reads: Reading; readonly title: string }[];
    readonly label: string;
    readonly line: string;
    readonly mark: string;
    readonly nested: boolean;
    readonly opens?: string;
    readonly preview?: Preview;
    readonly toggle?: Toggle;
    readonly trailing?: string;
};

/** One share of a whole, by its label: how much it holds. */
export type Share = { readonly amount: Quantity; readonly label: string };

/** One line of a file as it is written. */
export type Written = {
    readonly change: 'added' | 'changed' | 'plain';
    readonly text: string;
};

/** One part of a line of what a thing holds. */
export type Part =
    | {
          readonly kind: 'chip';
          readonly label: string;
          readonly mark: string;
          readonly opens?: string;
          readonly quiet: boolean;
      }
    | { readonly kind: 'word'; readonly text: string };

/** One row of a tree of files. */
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

/** What stands beside a tree: the thing open in it, over its own blocks. */
export type Panel = {
    readonly actions: readonly Action[];
    readonly badge?: Stamp;
    readonly blocks: readonly Block[];
    readonly label: string;
    readonly mark: string;
    readonly says: string;
};

/** One stage of a walk: its label, the page it opens, whether it is the current one, and the tone it was left in. */
export type Stage = {
    readonly current: boolean;
    readonly label: string;
    readonly opens: string;
    readonly tone?: Tone;
};

/** The step a walk is on: what is needed of it, what it says, its state or the field it has typed, its buttons. */
export type Stepped = {
    readonly actions: readonly Action[];
    readonly badge?: Stamp;
    readonly detail: string;
    readonly field?: { readonly argument: string; readonly label: string; readonly text: string };
    readonly label: string;
    readonly needed: string;
    readonly says: string;
};

/** One option of a choice: the button a press on it makes, whose label it is read by, and whether it is picked. */
export type Choosing = {
    readonly action: Action;
    readonly picked: boolean;
};

/**
 * What a setting is changed with: a choice among a few, each option a button and the one picked marked; or a switch,
 * on or off, with the button a press on it makes.
 */
export type Control =
    | { readonly kind: 'choice'; readonly options: readonly Choosing[] }
    | { readonly kind: 'switch'; readonly on: boolean; readonly press: Action };

/** One setting of a form: its label, what it does in a sentence, and what it is changed with. */
export type Setting = {
    readonly control: Control;
    readonly detail: string;
    readonly label: string;
};

/** One block of a page, of a closed list of fourteen. */
export type Block =
    | {
          readonly action?: Action;
          readonly detail: string;
          readonly kind: 'notice';
          readonly title: string;
          readonly tone: Tone;
      }
    | {
          readonly aside?: Aside;
          readonly cards: readonly Card[];
          readonly kind: 'cards';
          readonly title: string;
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
          readonly kind: 'form';
          readonly rows: readonly Setting[];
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
          readonly steps: readonly Stage[];
          readonly title: string;
      }
    | { readonly kind: 'shares'; readonly parts: readonly Share[]; readonly rest: Share }
    | { readonly kind: 'split'; readonly main: readonly Block[]; readonly side: readonly Block[] }
    | { readonly kind: 'tiles'; readonly tiles: readonly Tile[] };
