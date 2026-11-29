/** What a host asks a call with: the words of its command, answered as the document the call prints. */
export type Ask = (words: string[]) => unknown;

/** A display as a host holds it: the name a tab carries, and the drawing of a document, or nothing when the document is not its own. */
export interface Display {
    draw: (document: unknown) => string | undefined;
    name: string;
}

/** A tab of a machine, as the document `machines.show` carries it: every field an open string given by whoever added the tab. */
export interface Tab {
    call: string;
    display: string;
    id: string;
    title: string;
}

const entities: Record<string, string> = { '"': '&quot;', '&': '&amp;', '<': '&lt;', '>': '&gt;' };

/** A text made safe to place in markup. */
export function escaped(text: string): string {
    return text.replaceAll(/["&<>]/gu, (character) => entities[character] ?? character);
}

/** Whether a value is an object a display may read fields of. */
export function isDocument(value: unknown): value is object {
    return typeof value === 'object' && value !== null;
}

/**
 * The one way a display is declared, in an extension as in the core: its name, what makes a document its own, and the
 * drawing of that document. A display asks for nothing: it is handed the document its tab's call answered.
 */
export function defineDisplay<Document>(
    name: string,
    is: (document: unknown) => document is Document,
    draw: (document: Document) => string,
): Display {
    return { draw: (document) => (is(document) ? draw(document) : undefined), name };
}
