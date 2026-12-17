import { declare, kept, open } from '../../../../kernel/record/record.ts';
import type { Shelf, Book as Stored } from '../../../../kernel/record/record.ts';
import { bookOf } from '../../contract/device.ts';
import type { BookDocument } from '../../contract/device.ts';
// value: the store of the book, one document under one key, so a pairing and a forgetting each write it whole. Only
// the owner can pair a device again, so a reset never reaches it.
export const store = declare('device.book', kept, bookOf);

export function openBook(shelf: Shelf): Stored<BookDocument> {
    return open(store, bookOf, shelf);
}
