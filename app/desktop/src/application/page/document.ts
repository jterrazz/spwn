/** What a mark or a notice means: the verdict of who gave the document on what it says, never one the desktop forms. */
export type Tone = 'bad' | 'busy' | 'new' | 'ok' | 'plain' | 'warn';

/**
 * The units a number is given in: a share of a hundred; a size, from bytes to terabytes; a rate; a time, from
 * milliseconds to days; cores; or a count of things.
 */
export type Unit =
    | 'B'
    | 'cores'
    | 'count'
    | 'days'
    | 'GB'
    | 'h'
    | 'KB'
    | 'MB'
    | 'MB/s'
    | 'min'
    | 'ms'
    | 'percent'
    | 's'
    | 'TB';

/**
 * A number as the engine gives it, never as a sentence: its `value` in its `unit`; the whole it is a part `of`, in
 * the same unit, when it has one; the `things` counted, when it counts some; and a `note`, the one word the engine
 * says of it. The window forms what is read: "21.4" beside "of 32 GB · normal".
 */
export type Quantity = {
    readonly note?: string;
    readonly of?: number;
    readonly things?: string;
    readonly unit: Unit;
    readonly value: number;
};

/**
 * A number over time: its `points`, the oldest first, each in the unit of the quantity it is drawn beside, and the
 * `ceiling`, the value a full bar stands for. `measure` says which measure of the page it is, counted from one, so
 * the same measure is drawn the same wherever it appears; the window picks how.
 */
export type Series = {
    readonly ceiling: number;
    readonly measure: number;
    readonly points: readonly number[];
};

/**
 * What a call asks of the owner before it is made, as its command line does: `none`; `yes`, a yes or a no; or
 * `name`, the name of what it is made on, typed. One that asks says what is asked in a `title`, what is lost in a
 * `detail`, and the `label` of the button that answers yes.
 */
export type Asks =
    | {
          readonly detail: string;
          readonly kind: 'name' | 'yes';
          readonly label: string;
          readonly title: string;
      }
    | { readonly kind: 'none' };

/**
 * A button a document declares, of two kinds. A `call` names one call of the program as its command line does,
 * `machines.create`, with what it is made on as `target`, its `arguments`, and what it `asks` of the owner first;
 * pressing it asks the engine, which answers later. An `open` navigates to a page, and asks the engine nothing. The
 * desktop draws either and decides nothing of what a call does.
 */
export type Action =
    | {
          readonly arguments?: Readonly<Record<string, string>>;
          readonly asks: Asks;
          readonly call: string;
          readonly kind: 'call';
          readonly label: string;
          readonly target?: string;
          readonly weight: 'danger' | 'plain' | 'primary';
      }
    | {
          readonly kind: 'open';
          readonly label: string;
          readonly page: string;
          readonly weight: 'danger' | 'plain' | 'primary';
      };

/**
 * What a call became: `done`, with what the engine says of it and the page that `opens` on what it made, when it
 * made something to look at; or `refused`, with the engine's sentence.
 */
export type Outcome =
    | { readonly opens?: string; readonly says: string; readonly state: 'done' }
    | { readonly state: 'refused'; readonly why: string };

/**
 * One choice among a few, drawn as a segment: its `options`, each by the `id` a pick sends and the `label` it is
 * read by, and the id `picked`.
 */
export type Pick = {
    readonly options: readonly { readonly id: string; readonly label: string }[];
    readonly picked: string;
};

/**
 * One cell of a table: an `action`; an `amount`, a number in its unit; a `badge`, words under a tone; a `duration`,
 * in seconds; an `instant`, as the engine wrote it; a `meter`, an amount drawn as its share of its whole; a `named`
 * thing, with its mark as an entry of the navigation carries it, and the page it `opens` when its row is pressed; a
 * `spark`, an amount beside its short series; or plain `text`, `quiet` when it is said beside what matters.
 */
export type Cell =
    | { readonly action: Action; readonly kind: 'action' }
    | { readonly amount: Quantity; readonly kind: 'amount' }
    | { readonly amount: Quantity; readonly kind: 'meter'; readonly measure: number }
    | { readonly amount: Quantity; readonly kind: 'spark'; readonly series: Series }
    | { readonly at: string; readonly kind: 'instant' }
    | { readonly kind: 'badge'; readonly text: string; readonly tone: Tone }
    | { readonly kind: 'duration'; readonly seconds: number }
    | {
          readonly kind: 'named';
          readonly label: string;
          readonly mark: string;
          readonly nested: boolean;
          readonly opens?: string;
      }
    | { readonly kind: 'text'; readonly quiet: boolean; readonly text: string };

/** What is said at the end of a title, beside it: a few quiet words, or words under a tone. */
export type Aside = Extract<Cell, { readonly kind: 'badge' | 'text' }>;

/**
 * What a tile reads: an `amount`, a number the window forms; or what the engine `said` in its own words when it
 * gave no number the desktop can form, a `figure` cut out of them when there is one, and the `words` beside it. A
 * summary that was not read has no figure, and says so as its words.
 */
export type Reading =
    | { readonly amount: Quantity; readonly kind: 'amount' }
    | { readonly figure: string | undefined; readonly kind: 'said'; readonly words: string };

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
 * One block of a page, of a closed list: a `notice`, one thing said above the rest, with the action that answers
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
    | { readonly kind: 'split'; readonly main: readonly Block[]; readonly side: readonly Block[] }
    | { readonly kind: 'tiles'; readonly tiles: readonly Tile[] }
    | {
          readonly aside?: Aside;
          readonly kind: 'words';
          readonly text: string;
          readonly title: string;
      };

/**
 * The document of a page: the sentence under its name, the `actions` of its head, the first the one that leads, a
 * `span` picked beside them, a `scope` picked under them and the `tabs` it is cut in when it has some, its body as
 * blocks, in the order they are drawn, and `none`, what it says of itself while it holds no block.
 */
export type PageDocument = {
    readonly actions?: readonly Action[];
    readonly blocks: readonly Block[];
    readonly none?: string;
    readonly says: string;
    readonly scope?: Pick;
    readonly span?: Pick;
    readonly tabs?: Pick;
};

/**
 * What the engine answers for a page: `absent` when it gives no document for it; `loading` while it has not read it;
 * `unread` when it refused, `why` in its own words when it gave some and `marked` the mark it left when it gave
 * one; `unanswered` when it said nothing for `after` seconds, with the document it gave last when it gave one and
 * the `remedy`, the call that would bring an answer back, when who answers knows one; `read` with the document,
 * `at` the instant the engine read it, as the engine wrote it, when it gave one, and `kept` when the engine has
 * stopped answering since, so the document is the one read last.
 */
export type PageRead =
    | {
          readonly after: number;
          readonly document: PageDocument | undefined;
          readonly remedy: Action | undefined;
          readonly state: 'unanswered';
      }
    | {
          readonly at: string | undefined;
          readonly document: PageDocument;
          readonly kept: boolean;
          readonly state: 'read';
      }
    | {
          readonly marked: string | undefined;
          readonly state: 'unread';
          readonly why: string | undefined;
      }
    | { readonly state: 'absent' }
    | { readonly state: 'loading' };
