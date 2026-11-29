import type { Block } from './block.ts';
import type { Action, Outcome, Pattern, Pick, Space } from './value.ts';

export type * from './block.ts';
export type * from './value.ts';

/** The number of the API this surface is written for: the one every manifest carries. */
export const api = 9;

/**
 * What a call that asks says before it runs, as its declaration writes it: its question, what the call does in one
 * sentence, and what is lost once it ran. A document says only that its button asks; the sheet reads the rest here.
 */
export type Question = {
    readonly detail: string;
    readonly loses: string;
    readonly title: string;
};

/** The document of a page, as `core/kernel/page` writes it, key for key. */
export type PageDocument = {
    readonly actions?: readonly Action[];
    readonly blocks: readonly Block[];
    readonly none?: string;
    readonly says: string;
    readonly scope?: Pick;
    readonly span?: Pick;
    readonly tabs?: Pick;
};

/** What the reading of a page is, at one moment. */
export type PageRead =
    | {
          readonly after: number;
          readonly document?: PageDocument;
          readonly remedy?: Action;
          readonly state: 'unanswered';
      }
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
