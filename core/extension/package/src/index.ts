/** The number of the API this surface is written for: the one every manifest carries. */
export const api = 7;

/** What a face asks a call with: the words of its command, answered as the document the call prints. */
export type Ask = (words: string[]) => unknown;

/** What a mark or a notice means: the verdict of who gave the document on what it says. */
export type Tone = 'bad' | 'busy' | 'new' | 'ok' | 'plain' | 'warn';

/** The units a number is given in. */
export type Unit = 'count' | 'GB' | 'MB' | 'MB/s' | 'min' | 'percent';

/** The layout a page is drawn in, one of six. */
export type Pattern = 'dashboard' | 'document' | 'gallery' | 'object' | 'settings' | 'table';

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

/** A button a document declares: it asks a call of the program, or it opens a page. */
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

/** What a call a button asked became. */
export type Outcome =
    | { readonly says: string; readonly state: 'done' }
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

/** One block of a page, of a closed list of four. */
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

/** The document of a page, as `core/kernel/page` writes it, key for key. */
export type PageDocument = {
    readonly actions?: readonly Action[];
    readonly blocks: readonly Block[];
    readonly none?: string;
    readonly says: string;
    readonly scope?: Pick;
    readonly span?: Pick;
};

/** What the reading of a page is, at one moment. */
export type PageRead =
    | { readonly after: number; readonly document?: PageDocument; readonly state: 'unanswered' }
    | {
          readonly at?: string;
          readonly document: PageDocument;
          readonly kept: boolean;
          readonly state: 'read';
      }
    | { readonly marked?: string; readonly state: 'unread'; readonly why?: string }
    | { readonly state: 'absent' }
    | { readonly state: 'loading' };

/** One entry of a navigation tree: the page it opens, by name. */
export type NavigationEntry = {
    readonly label: string;
    readonly mark: string;
    readonly nested: boolean;
    readonly note?: { readonly text: string; readonly urgent: boolean };
    readonly page: string;
};

/** A group of entries; one that was not read lists nothing and says so. */
export type NavigationGroup = {
    readonly entries: readonly NavigationEntry[];
    readonly title?: string;
    readonly unread?: { readonly why?: string };
};

/** The navigation of the program: the tree of each space, and what waits outside them. */
export type Navigation = Readonly<Record<Space, readonly NavigationGroup[]>> & {
    readonly waiting?: { readonly inbox: number; readonly settings: number };
};

/** What a page is read under: the id of the span and of the scope its document offers. */
export type Asked = { readonly scope?: string; readonly span?: string };

/**
 * One call of the program, as its command line names it: what it is made on, the value of the input its declaration
 * marks as its subject or the machine it acts on, and its arguments, each under the name its declaration gives the
 * input. It holds no word of confirmation: only the sheet of the program confirms.
 */
export type Call = {
    readonly arguments: Readonly<Record<string, string>>;
    readonly call: string;
    readonly target?: string;
};

/** A page of a machine, as `machines.show` lists it: a page that says no code has a body of blocks. */
export type Page = {
    readonly call: string;
    readonly code?: string;
    readonly id: string;
    readonly pattern: Pattern;
    readonly title: string;
};

/**
 * What the body of a coded page reaches, and nothing else: the calls of its own extension, read under what is asked
 * of the page, and made through the sheets of the program.
 */
export type Client = {
    readonly act: (call: Call) => Promise<Outcome>;
    readonly read: (call: string, asked: Asked) => Promise<unknown>;
};

/** The body of a coded page as a face holds it: the name its page carries, and the drawing of a document. */
export type CodedPage = {
    readonly code: string;
    readonly draw: (document: unknown) => string | undefined;
};

const entities: Record<string, string> = { '"': '&quot;', '&': '&amp;', '<': '&lt;', '>': '&gt;' };

/** A text made safe to place in markup. */
export function escaped(text: string): string {
    return text.replaceAll(/["&<>]/gu, (character) => entities[character] ?? character);
}

/** Whether a value is an object a body may read fields of. */
export function isDocument(value: unknown): value is object {
    return typeof value === 'object' && value !== null;
}

/**
 * The one way the body of a page is written in code, in an extension as in the core: the name its page carries, what
 * makes a document its own, and the drawing of that document. A body asks for nothing: it is handed the document the
 * call of its page answered, and draws nothing for a document that is not its own.
 */
export function definePage<Document>(
    code: string,
    is: (document: unknown) => document is Document,
    draw: (document: Document) => string,
): CodedPage {
    return { code, draw: (document) => (is(document) ? draw(document) : undefined) };
}
