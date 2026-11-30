/** What a face asks a call with: the words of its command, answered as the document the call prints. */
export type Ask = (words: string[]) => unknown;

/** What a mark or a notice means: the verdict of who gave the document on what it says. */
export type Tone = 'bad' | 'busy' | 'new' | 'ok' | 'plain' | 'warn';

/** The units a number is given in. */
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

/** The layout a page is drawn in, one of six. */
export type Pattern = 'dashboard' | 'document' | 'gallery' | 'object' | 'settings' | 'table';

/** The icon a face draws beside a page in its tree, of one closed list of generic shapes. */
export type Icon =
    | 'arrows'
    | 'checklist'
    | 'database'
    | 'grid'
    | 'key'
    | 'layers'
    | 'link'
    | 'plug'
    | 'pulse'
    | 'server'
    | 'shapes'
    | 'sun';

/** The three spaces of the program. */
export type Space = 'agent' | 'machine' | 'os';

/** A number as the engine gives it, never as a sentence. */
export type Quantity = {
    readonly note?: string;
    readonly of?: number;
    readonly things?: string;
    readonly unit: Unit;
    readonly value: number;
};

/** A number over time: its points, the oldest first. */
export type Series = {
    readonly ceiling: number;
    readonly measure: number;
    readonly points: readonly number[];
};

/**
 * What a call asks of the owner before it is made: nothing, a yes, or a name typed, and then which input of the
 * call is typed. The question and what is lost are the declaration of the call's.
 */
export type Asks =
    | { readonly input: string; readonly kind: 'name' }
    | { readonly kind: 'none' | 'yes' };

/** A button a document declares: it asks a call of the program, or it opens a page. */
export type Action =
    | {
          readonly arguments?: Readonly<Record<string, string>>;
          readonly asks: Asks;
          readonly call: string;
          readonly kind: 'call';
          readonly label: string;
          readonly target?: string;
          readonly waits?: string;
          readonly weight: 'danger' | 'plain' | 'primary';
      }
    | {
          readonly kind: 'open';
          readonly label: string;
          readonly page: string;
          readonly weight: 'danger' | 'plain' | 'primary';
      };

/** What a call a button asked became. */
export type Outcome =
    | { readonly opens?: string; readonly says: string; readonly state: 'done' }
    | { readonly state: 'refused'; readonly why: string };

/** One choice among a few, and the id picked. */
export type Pick = {
    readonly options: readonly { readonly id: string; readonly label: string }[];
    readonly picked: string;
};

/** One cell of a table, of a closed list of nine. */
export type Cell =
    | { readonly action: Action; readonly kind: 'action' }
    | { readonly amount: Quantity; readonly kind: 'amount' }
    | {
          readonly amount: Quantity;
          readonly kind: 'meter';
          readonly measure: number;
          readonly whole?: boolean;
      }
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

/** What a tile reads: an amount, or what was said in words. */
export type Reading =
    | { readonly amount: Quantity; readonly kind: 'amount' }
    | { readonly figure?: string; readonly kind: 'said'; readonly words: string };

/** One tile of a row of tiles. */
export type Tile = {
    readonly line: string;
    readonly reads: Reading;
    readonly series?: Series;
    readonly title: string;
};

/** One line a page says where it is not open. */
export type Brief = {
    readonly says: string;
    readonly title: string;
};
