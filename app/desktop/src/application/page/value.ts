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
