/** What a mark or a notice means: the verdict of who gave the document on what it says, never one the desktop forms. */
export type Tone = 'bad' | 'busy' | 'new' | 'ok' | 'plain' | 'warn';

/** The units a number is given in: a share of a hundred, a size, a rate, a time, or a count of things. */
export type Unit = 'count' | 'GB' | 'MB' | 'MB/s' | 'min' | 'percent';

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
 * A button a document declares, of two kinds. A `call` names one call of the program as its command line does,
 * `machines.create`, with what it is made on as `target`, its `arguments`, and whether the owner `confirms` it
 * first; pressing it asks the engine, which answers later. An `open` navigates to a page, and asks the engine
 * nothing. The desktop draws either and decides nothing of what a call does.
 */
export type Action =
    | {
          readonly arguments?: Readonly<Record<string, string>>;
          readonly call: string;
          readonly confirms: boolean;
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

/** What a call became: `done`, with what the engine says of it, or `refused`, with the engine's sentence. */
export type Outcome =
    | { readonly says: string; readonly state: 'done' }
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
 * One block of a page, of a closed list: a `notice`, one thing said above the rest, with the action that answers
 * it; `tiles`, a row of figures; `briefs`, one compact line of what carries no figure, which says `none` when it
 * holds no brief; and a `table` under its title, which says `none` when it has no row.
 */
export type Block =
    | {
          readonly action?: Action;
          readonly detail: string;
          readonly kind: 'notice';
          readonly title: string;
          readonly tone: Tone;
      }
    | { readonly briefs: readonly Brief[]; readonly kind: 'briefs'; readonly none: string }
    | {
          readonly columns: readonly string[];
          readonly kind: 'table';
          readonly none: string;
          readonly rows: readonly (readonly Cell[])[];
          readonly title: string;
      }
    | { readonly kind: 'tiles'; readonly tiles: readonly Tile[] };

/**
 * The document of a page: the sentence under its name, the `actions` of its head, the first the one that leads, a
 * `span` picked beside them and a `scope` picked under them when it has one, its body as blocks, in the order they
 * are drawn, and `none`, what it says of itself while it holds no block.
 */
export type PageDocument = {
    readonly actions?: readonly Action[];
    readonly blocks: readonly Block[];
    readonly none?: string;
    readonly says: string;
    readonly scope?: Pick;
    readonly span?: Pick;
};

/**
 * What the engine answers for a page: `absent` when it gives no document for it; `loading` while it has not read it;
 * `unread` when it refused, `why` in its own words when it gave some and `marked` the mark it left when it gave
 * one; `unanswered` when it said nothing for `after` seconds, with the document it gave last when it gave one;
 * `read` with the document, `at` the instant the engine read it, as the engine wrote it, when it gave one, and
 * `kept` when the engine has stopped answering since, so the document is the one read last.
 */
export type PageRead =
    | {
          readonly after: number;
          readonly document: PageDocument | undefined;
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
