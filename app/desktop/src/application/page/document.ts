/** What a mark or a notice means: the verdict of who gave the document on what it says, never one the desktop forms. */
export type Tone = 'bad' | 'busy' | 'new' | 'ok' | 'plain' | 'warn';

/**
 * A button a document declares: its `label`, how much it weighs beside the others, and the `intent` handed back to
 * the engine when it is pressed. The desktop draws it and decides nothing of what it does.
 */
export type Action = {
    readonly intent: string;
    readonly label: string;
    readonly weight: 'danger' | 'plain' | 'primary';
};

/** One choice among a few, drawn as a segment: its `options`, the one `picked`, and the `intent` a pick hands back. */
export type Pick = {
    readonly intent: string;
    readonly options: readonly string[];
    readonly picked: number;
};

/**
 * One cell of a table: a `badge`, words under a tone; a `named` thing, with its mark as an entry of the navigation
 * carries it, and the page it `opens` when its row is pressed; plain `text`, `quiet` when it is said beside what
 * matters; a `spark`, a short series beside its last figure; a `meter`, a share of a whole out of a hundred beside
 * its figure; or an `action`. A spark and a meter take the data `colour` named.
 */
export type Cell =
    | { readonly action: Action; readonly kind: 'action' }
    | {
          readonly colour: string;
          readonly kind: 'meter';
          readonly share: number;
          readonly text: string;
      }
    | {
          readonly colour: string;
          readonly kind: 'spark';
          readonly series: readonly number[];
          readonly text: string;
      }
    | { readonly kind: 'badge'; readonly text: string; readonly tone: Tone }
    | {
          readonly kind: 'named';
          readonly label: string;
          readonly mark: string;
          readonly nested: boolean;
          readonly opens?: string;
      }
    | { readonly kind: 'text'; readonly quiet: boolean; readonly text: string };

/**
 * One tile, a summary in one glance: its `title`; one `figure` with its `unit`, or no figure and the words that
 * matter as its unit; one `line`, the rest of what was said; and a `series`, the figure over time, each point a
 * share of the tile's height out of a hundred, drawn in the data `colour` named. A summary that was not read has no
 * figure, says so as its unit, and why as its line.
 */
export type Tile = {
    readonly colour?: string;
    readonly figure: string | undefined;
    readonly line: string;
    readonly series: readonly number[] | undefined;
    readonly title: string;
    readonly unit: string;
};

/** One brief: a title and the few words said of it, where a tile would be too much. */
export type Brief = {
    readonly says: string;
    readonly title: string;
};

/**
 * One block of a page, of a closed list: a `notice`, one thing said above the rest, with the action that answers
 * it; `tiles`, a row of figures; `briefs`, one compact line of what carries no figure, which says `none` when it
 * holds no brief; a `table` under its title, the places of the columns that hold figures in `ends`, which says
 * `none` when it has no row; and a `blank`, what stands in the place of a body with nothing to draw.
 */
export type Block =
    | {
          readonly action?: Action;
          readonly detail: string;
          readonly kind: 'blank';
          readonly mark: string;
          readonly title: string;
      }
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
          readonly ends?: readonly number[];
          readonly kind: 'table';
          readonly none: string;
          readonly rows: readonly (readonly Cell[])[];
          readonly title: string;
      }
    | { readonly kind: 'tiles'; readonly tiles: readonly Tile[] };

/**
 * The document of a page: the sentence under its name, the `actions` of its head, the first the one that leads, a
 * `span` picked beside them and a `scope` picked under them when it has one, and its body as blocks, in the order
 * they are drawn.
 */
export type PageDocument = {
    readonly actions?: readonly Action[];
    readonly blocks: readonly Block[];
    readonly says: string;
    readonly scope?: Pick;
    readonly span?: Pick;
};

/**
 * What the engine answers for a page: `absent` when it gives no document for it; `loading` while it has not read it;
 * `unread` when it refused, `why` in its own words when it gave some and `marked` the mark it left when it gave
 * one; `read` with the document, `at` the instant the engine read it, as the engine wrote it, when it gave one, and
 * `kept` when the engine has stopped answering since, so the document is the one read last.
 */
export type PageRead =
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
