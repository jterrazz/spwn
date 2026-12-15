import { cell, plain } from '../ui/view.ts';
import type { Block, Cell, Field, View } from '../ui/view.ts';
import { isDocument } from './read.ts';

// value: whether a value is a document, its keys read as they are.
function keyed(value: unknown): value is Readonly<Record<string, unknown>> {
    return isDocument(value);
}

// value: a value said in a few words, the way a cell holds it: a text as it is, a number as it is written, yes or no,
// a list one value after another, and a document each key with its value; nothing for an empty value.
function said(value: unknown): string {
    if (typeof value === 'string') {
        return value;
    }
    if (typeof value === 'number') {
        return String(value);
    }
    if (typeof value === 'boolean') {
        return value ? 'yes' : 'no';
    }
    if (Array.isArray(value)) {
        return value
            .map((one) => said(one))
            .filter((one) => one !== '')
            .join(', ');
    }
    if (keyed(value)) {
        return Object.entries(value)
            .map(([key, inner]) => [key, said(inner)] as const)
            .filter(([, inner]) => inner !== '')
            .map(([key, inner]) => `${key} ${inner}`)
            .join('; ');
    }
    return '';
}

// value: whether a value is a list whose every item is a document, the rows of a table.
function rowsOf(value: unknown): readonly Readonly<Record<string, unknown>>[] | undefined {
    if (!Array.isArray(value) || value.length === 0) {
        return undefined;
    }
    const rows = value.filter((one) => keyed(one));
    return rows.length === value.length ? rows : undefined;
}

// value: the columns of rows, each key in the order it is first met.
function columnsOf(rows: readonly Readonly<Record<string, unknown>>[]): readonly string[] {
    const columns: string[] = [];
    for (const row of rows) {
        for (const key of Object.keys(row)) {
            if (!columns.includes(key)) {
                columns.push(key);
            }
        }
    }
    return columns;
}

function table(key: string, rows: readonly Readonly<Record<string, unknown>>[]): readonly Block[] {
    const columns = columnsOf(rows);
    const cells = rows.map((row) => columns.map((column): Cell => plain(said(row[column]))));
    return [
        { kind: 'heading', text: cell(key, 'strong') },
        { columns, kind: 'table', rows: cells },
    ];
}

// invariant: a document no presenter of its own draws is drawn as it is, key by key in its order: a value said in a
// few words is a field, a list of documents is a table under its key, a list of values is one line each under its key,
// a document is its own blocks under its key, and an empty list is said empty under its key. Nothing is left out but an empty text, and nothing is judged: no order,
// count or comparison is the presenter's, so the three forms of one document still say the same thing.
export function drawn(document: unknown): View {
    const blocks: Block[] = [];
    let fields: Field[] = [];
    const flush = (): void => {
        if (fields.length > 0) {
            blocks.push({ fields, kind: 'fields' });
            fields = [];
        }
    };
    for (const [key, value] of Object.entries(keyed(document) ? document : {})) {
        const rows = rowsOf(value);
        if (rows !== undefined) {
            flush();
            blocks.push(...table(key, rows));
        } else if (Array.isArray(value) && value.length === 0) {
            flush();
            blocks.push(
                { kind: 'heading', text: cell(key, 'strong') },
                { kind: 'lines', lines: [cell('none', 'muted')] },
            );
        } else if (
            Array.isArray(value) &&
            value.every((one) => !keyed(one) && !Array.isArray(one))
        ) {
            flush();
            blocks.push(
                { kind: 'heading', text: cell(key, 'strong') },
                { kind: 'lines', lines: value.map((one) => plain(said(one))) },
            );
        } else if (keyed(value) && Object.values(value).some((one) => rowsOf(one) !== undefined)) {
            flush();
            blocks.push({ kind: 'heading', text: cell(key, 'strong') }, ...drawn(value).blocks);
        } else if (said(value) !== '') {
            fields.push({ label: key, value: plain(said(value)) });
        }
    }
    flush();
    return { blocks };
}
