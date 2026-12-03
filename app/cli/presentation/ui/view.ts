// value: how much a cell matters, by a name of the tones of `messages.yaml`; the adapter that knows who reads turns it
// into a colour, or into nothing. Empty is said plainly.
export type Tone = '' | 'accent' | 'error' | 'muted' | 'ok' | 'strong' | 'warn';

// value: the mark before a cell, one of four: as it should be, worse than it should be, not there, broken. Empty is no
// mark. The glyph is the adapter's, which draws none for a pipe.
export type Mark = '' | 'absent' | 'broken' | 'degraded' | 'fine';

// value: one cell: its text, the tone it is said in, and the mark before it.
export type Cell = { readonly mark: Mark; readonly text: string; readonly tone: Tone };

// value: one label and what is read of it.
export type Field = { readonly label: string; readonly value: Cell };

// value: a line above what follows, which says what it is about.
export type Heading = { readonly kind: 'heading'; readonly text: Cell };

// value: labels each with a value, one per line.
export type Fields = { readonly fields: readonly Field[]; readonly kind: 'fields' };

// value: rows of cells under the columns that name them.
export type Table = {
    readonly columns: readonly string[];
    readonly kind: 'table';
    readonly rows: readonly (readonly Cell[])[];
};

// value: lines said one after another.
export type Lines = { readonly kind: 'lines'; readonly lines: readonly Cell[] };

// value: what was refused, in the words of its owner, then what to do about it, led by the word that says so.
export type Refusal = {
    readonly kind: 'refusal';
    readonly leads: string;
    readonly repair: string;
    readonly says: string;
};

// value: one block of a view, of a closed list: a heading, fields, a table, lines, a refusal.
export type Block = Fields | Heading | Lines | Refusal | Table;

// value: what a command shows, as a value: blocks in the order they are drawn. It names no thing of the program: a
// presenter fills it, and an adapter writes it for the reader it has, a person or a pipe.
export type View = { readonly blocks: readonly Block[] };

// value: the kinds of block a view may hold, by the word each says.
export const kinds: readonly Block['kind'][] = ['heading', 'fields', 'table', 'lines', 'refusal'];

// value: one cell, plain unless a tone or a mark is given.
export function cell(text: string, tone: Tone = '', mark: Mark = ''): Cell {
    return { mark, text, tone };
}

// value: one text with nothing more to say.
export function plain(text: string): Cell {
    return cell(text);
}
