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

/** One tile: what it is about, the words that matter most, and the rest of what was said. */
export type Tile = {
    readonly label: string;
    readonly note: string;
    readonly value: string;
};

/**
 * One block of a page, of a closed list: a `notice`, one thing said above the rest; `tiles`, a row of short
 * readings; a `table` under its title, which says `none` when it has no row.
 */
export type Block =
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
 * `unread` when it refused, `why` in its own words when it gave some; `read` with the document, `kept` when the
 * engine has stopped answering since, so the document is the one read last.
 */
export type PageRead =
    | { readonly document: PageDocument; readonly kept: boolean; readonly state: 'read' }
    | { readonly state: 'absent' }
    | { readonly state: 'loading' }
    | { readonly state: 'unread'; readonly why: string | undefined };
