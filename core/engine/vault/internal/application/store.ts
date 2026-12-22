import { marshal } from '../../../../kernel/call/json.ts';
import { declare, kept, open } from '../../../../kernel/record/record.ts';
import type { Shelf, Book as Stored } from '../../../../kernel/record/record.ts';
import { bookOf } from '../../contract/vault.ts';
import type { BookDocument, Entry, Row } from '../../contract/vault.ts';
import { grantee } from '../domain/book.ts';
import type { Book } from '../domain/book.ts';

// value: one book of names, kinds and grants plus an empty book per unfinished removal. No value is stored here.
export const store = declare('vault.book', kept, bookOf);

export const bookKey = 'book';

const encoder = new TextEncoder();

export function openBook(shelf: Shelf): Stored<BookDocument> {
    return open(store, bookOf, shelf);
}

// value: the book as the memory keeps it: its kind, then its secrets in the order kept.
export function written(book: Book): Uint8Array {
    return encoder.encode(marshal({ kind: bookOf.kind, ...book.document() }));
}

// value: a moment as Go's `time.RFC3339` writes it in UTC, truncated to the second.
export function rfc3339(moment: Date): string {
    return `${moment.toISOString().slice(0, 19)}Z`;
}

export function rowOf(entry: Entry): Row {
    return {
        name: entry.name,
        kind: entry.kind,
        granted: entry.granted.map(grantee).toSorted(),
        added: entry.added,
    };
}
