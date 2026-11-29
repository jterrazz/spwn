/** What a mark or a notice means: the engine's own verdict on what it says, never one the desktop forms. */
export type Tone = 'bad' | 'new' | 'ok' | 'plain' | 'warn';

/**
 * One cell of a table: a `badge`, words under a tone; a `named` thing, with its mark as an entry of the navigation
 * carries it; or plain `text`, `quiet` when it is said beside what matters.
 */
export type Cell =
    | { readonly kind: 'badge'; readonly text: string; readonly tone: Tone }
    | {
          readonly kind: 'named';
          readonly label: string;
          readonly mark: string;
          readonly nested: boolean;
      }
    | { readonly kind: 'text'; readonly quiet: boolean; readonly text: string };

/**
 * One tile, a summary in one glance: its `title`; one `figure` with its `unit`, or no figure and the words that
 * matter as its unit; one `line`, the rest of what was said; and a `series`, the figure over time, when one is
 * given. A summary that was not read has no figure, says so as its unit, and why as its line.
 */
export type Tile = {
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
 * One block of a page, of a closed list: a `notice`, one thing said above the rest; `tiles`, a row of figures;
 * `briefs`, one compact line of what carries no figure, which says `none` when it holds no brief; a `table` under
 * its title, which says `none` when it has no row.
 */
export type Block =
    | { readonly briefs: readonly Brief[]; readonly kind: 'briefs'; readonly none: string }
    | {
          readonly columns: readonly string[];
          readonly kind: 'table';
          readonly none: string;
          readonly rows: readonly (readonly Cell[])[];
          readonly title: string;
      }
    | {
          readonly detail: string;
          readonly kind: 'notice';
          readonly title: string;
          readonly tone: Tone;
      }
    | { readonly kind: 'tiles'; readonly tiles: readonly Tile[] };

/** The document of a page: the sentence under its name, and its body as blocks, in the order they are drawn. */
export type PageDocument = {
    readonly blocks: readonly Block[];
    readonly says: string;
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
