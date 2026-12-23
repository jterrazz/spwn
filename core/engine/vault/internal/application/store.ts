import { marshal } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { damaged, declare, kept, Book as Stored } from '../../../../kernel/record/record.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import { bookUnread } from '../../contract/modes.ts';
import { bookOf } from '../../contract/vault.ts';
import type { BookDocument, Entry, Row } from '../../contract/vault.ts';
import { grantee } from '../domain/book.ts';
import type { Book } from '../domain/book.ts';

// value: one book of names, kinds and grants plus an empty book per unfinished removal. No value is stored here.
export const store = declare('vault.book', kept, bookOf);

export const bookKey = 'book';

const encoder = new TextEncoder();

// invariant: a book that cannot be read is refused by the vault's own words, naming the record and quoting nothing of
// it; the mark of a removal says all it has to by being there, so one that cannot be read still holds back its grants.
class Vaulted extends Stored<BookDocument> {
    override async get(
        context: Context,
        key: string,
    ): Promise<readonly [BookDocument | undefined, boolean]> {
        try {
            return await super.get(context, key);
        } catch (error) {
            if (held(error)?.mode !== damaged) {
                throw error;
            }
            if (key === bookKey) {
                throw bookUnread.of(`${store.name}/${key}`);
            }
            return [undefined, true];
        }
    }
}

export function openBook(shelf: Shelf): Stored<BookDocument> {
    return new Vaulted(store, bookOf, shelf);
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
