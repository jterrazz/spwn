import type { Context } from '../confirmation/context.ts';
import { failed, refused } from '../failure/failure.ts';
import { Mode } from '../failure/mode.ts';
import type { Described, Node, Refusals } from '../schema/schema.ts';

// value: what emptying the program's memory does to a store: a store only the owner could fill again is kept, and
// one the program fills again by itself is emptied.
export type Keeping = 'kept' | 'refillable';

// value: what only the owner can redo; a reset never reaches it, and a change of its shape owes a step.
export const kept: Keeping = 'kept';
// value: what the program fills again by itself; a reset empties it.
export const refillable: Keeping = 'refillable';

// value: the creation of a machine one row of a store keeps a record about, read from its key alone; empty for a key
// about no machine.
export type About = (key: string) => string;

// value: one store of documents, declared once by the brick that keeps it: its name, `<noun>.<store>`, what a reset
// does to it, the one description each of its documents is read by, and, for a store that keeps records about
// machines, the creation each key is about.
export type Store = {
    readonly about?: About;
    readonly document: Described;
    readonly keeping: Keeping;
    readonly name: string;
};

// value: the creation of This Mac, which no record makes and no delete takes.
export const thisMacCreation = 'this-mac';

// invariant: a creation is a machine's id, an `@`, then the digits of when its record was written, or This Mac's; a
// name or a bare id is none, since a machine made again under that name shares it (plan amendment 206).
export function isCreation(word: string): boolean {
    return word === thisMacCreation || /^[a-z0-9][a-z0-9-]{0,62}@[0-9TZ]+$/u.test(word);
}

// invariant: a machine deleted has every row the stores keep about its creation deleted, each by its key, and no other
// row; a word that is no creation forgets nothing. It answers how many rows it deleted.
export async function forgotten(
    stores: readonly Store[],
    shelf: Shelf,
    context: Context,
    creation: string,
): Promise<number> {
    if (!isCreation(creation) || creation === thisMacCreation) {
        return 0;
    }
    let count = 0;
    for (const store of stores) {
        const { about } = store;
        if (about === undefined) {
            continue;
        }
        for (const row of await shelf.list(context, store.name)) {
            if (about(row.key) === creation) {
                await shelf.delete(context, store.name, row.key);
                count += 1;
            }
        }
    }
    return count;
}

// value: one document as it is kept: its store, its key in that store, and its bytes, written as they were judged.
export type Row = {
    readonly document: Uint8Array;
    readonly key: string;
    readonly store: string;
};

// value: one store's part in a rekey: for each row the store keeps, the key and the document the row takes, or moved
// false for a row left as it is; a move that fails throws.
export type Move = {
    readonly row: (
        key: string,
        document: Uint8Array,
    ) => readonly [to: string, next: Uint8Array, moved: boolean];
    readonly store: string;
};

// value: what keeps the rows of every store, as an adapter answers it. Each write is atomic alone: it lands whole or
// not at all. A list is sorted by key, and every row of every store by store, then key, the bytes of each name
// compared. An amend reads and writes one row in one step, so two amends never interleave; a change that fails
// writes nothing. Emptying several stores is one step too, and so is a rekey. A document not found is answered empty.
// invariant: a rekey runs the plan `planned` draws from its moves, in one step: every row each move moves, to its key
// and its document, or none when the plan is refused; a row no move moves is left as it is.
export type Shelf = {
    readonly all: (context: Context) => Promise<readonly Row[]>;
    readonly amend: (
        context: Context,
        store: string,
        key: string,
        change: (current: Uint8Array, found: boolean) => Uint8Array,
    ) => Promise<void>;
    readonly delete: (context: Context, store: string, key: string) => Promise<void>;
    readonly empty: (context: Context, ...stores: readonly string[]) => Promise<void>;
    readonly get: (
        context: Context,
        store: string,
        key: string,
    ) => Promise<readonly [document: Uint8Array, found: boolean]>;
    readonly list: (context: Context, store: string) => Promise<readonly Row[]>;
    readonly put: (
        context: Context,
        store: string,
        key: string,
        document: Uint8Array,
    ) => Promise<void>;
    readonly rekey: (context: Context, moves: readonly Move[]) => Promise<void>;
};

export const unfit = new Mode({
    code: 'record.unfit',
    repair: 'write the document its store describes: the refusal above says which key is wrong',
    type: refused,
    when: 'the document does not fit the description of its store, so it is not written',
});

export const damaged = new Mode({
    code: 'record.damaged',
    repair: 'print the memory to read the document, then report it: the store owes a step that reads it',
    type: failed,
    when: 'a document kept in the store no longer fits its description, so it is not read and nothing is written over it',
});

export const held = new Mode({
    code: 'record.held',
    repair: 'pick a key no document is kept at',
    type: refused,
    when: 'a document is kept at that key already, so nothing was moved onto it',
});

// invariant: a store is named `<noun>.<store>`, keeps or refills, and is read by a description, or declaring it
// throws: a store that cannot be judged is refused when the program is composed.
const named = /^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/u;

// value: a description that reads a document as T, which a document of the schema is; a store is declared with the
// one its brick describes.
export type Reading<T> = Described & {
    readonly parse: (
        file: string,
        raw: string | Uint8Array,
    ) => readonly [T | undefined, Node | null, Refusals];
};

// value: one document of a book, read, with its key.
export type Entry<T> = {
    readonly document: T;
    readonly key: string;
};

export function declare<T>(
    name: string,
    keeping: Keeping,
    document: Reading<T>,
    about?: About,
): Store {
    if (!named.test(name)) {
        throw new TypeError(`record: ${name} is not named <noun>.<store>`);
    }
    if (keeping !== kept && keeping !== refillable) {
        throw new TypeError(`record: ${name} neither keeps nor refills`);
    }
    return about === undefined ? { document, keeping, name } : { about, document, keeping, name };
}

// value: what a document read with no refusal and no value is told.
const noValue = 'it is read to no value';

// value: the refusals of a document as the cause of a failure, worded as the reading words them.
function refusal(refusals: Refusals): Error {
    return new Error(refusals.length > 0 ? refusals.error() : noValue, { cause: refusals });
}

// value: a store whose documents are read as T.
// invariant: a book reads and writes its own store alone, each document through its description.
export class Book<T> {
    readonly store: Store;
    readonly #document: Reading<T>;
    readonly #shelf: Shelf;

    constructor(store: Store, document: Reading<T>, shelf: Shelf) {
        this.store = store;
        this.#document = document;
        this.#shelf = shelf;
    }

    // invariant: a document is judged before it is written, and one that does not fit is refused with every sentence
    // of its refusal and leaves the store as it was.
    async put(context: Context, key: string, document: Uint8Array): Promise<void> {
        this.#keyed(key);
        this.#judged(key, document);
        await this.#shelf.put(context, this.store.name, key, document);
    }

    async get(context: Context, key: string): Promise<readonly [T | undefined, boolean]> {
        this.#keyed(key);
        const [raw, found] = await this.#shelf.get(context, this.store.name, key);
        return found ? [this.#read(key, raw), true] : [undefined, false];
    }

    // invariant: a listing reads every document it can: a damaged one is skipped and its key named, so one bad row
    // never hides the others.
    async list(context: Context): Promise<readonly [entries: Entry<T>[], damaged: string[]]> {
        const rows = await this.#shelf.list(context, this.store.name);
        const entries: Entry<T>[] = [];
        const skipped: string[] = [];
        for (const row of rows) {
            const [read, refusals] = this.#parsed(row.key, row.document);
            if (refusals === undefined) {
                entries.push({ document: read, key: row.key });
            } else {
                skipped.push(row.key);
            }
        }
        return [entries, skipped];
    }

    // invariant: an amend is handed the document as it is read, and what it answers is judged before it is written, in
    // the same step; a damaged document is never written over.
    async amend(
        context: Context,
        key: string,
        change: (current: T | undefined, found: boolean) => Uint8Array,
    ): Promise<void> {
        this.#keyed(key);
        await this.#shelf.amend(context, this.store.name, key, (raw, found) => {
            const next = change(found ? this.#read(key, raw) : undefined, found);
            this.#judged(key, next);
            return next;
        });
    }

    async delete(context: Context, key: string): Promise<void> {
        this.#keyed(key);
        await this.#shelf.delete(context, this.store.name, key);
    }

    // invariant: a key is well-formed text, so no two keys a shelf keeps as UTF-8 are one, and a key sorts by its bytes.
    #keyed(key: string): void {
        if (!key.isWellFormed()) {
            throw unfit.of(
                `${this.store.name}/${key.toWellFormed()}: its key is not well-formed text`,
            );
        }
    }

    // invariant: a document is written only when it reads to a value: one refused, or read to no value with no
    // refusal, is unfit, so nothing is kept that the book could not read back.
    #judged(key: string, document: Uint8Array): void {
        const [, refusals] = this.#parsed(key, document);
        if (refusals !== undefined) {
            throw unfit.because(`${this.store.name}/${key}`, refusal(refusals));
        }
    }

    #parsed(
        key: string,
        raw: Uint8Array,
    ): readonly [T, undefined] | readonly [undefined, Refusals] {
        const [read, , refusals] = this.#document.parse(`${this.store.name}/${key}`, raw);
        return refusals.length > 0 || read === undefined
            ? [undefined, refusals]
            : [read, undefined];
    }

    #read(key: string, raw: Uint8Array): T {
        const [read, refusals] = this.#parsed(key, raw);
        if (refusals !== undefined) {
            const said = refusals.length > 0 ? refusals.sentences().join('; ') : noValue;
            throw damaged.of(`${this.store.name}/${key}: ${said}`);
        }
        return read;
    }
}

export function open<T>(store: Store, document: Reading<T>, shelf: Shelf): Book<T> {
    if (store.document.named() !== document.named()) {
        throw new TypeError(`record: ${store.name} is not read by ${document.named()}`);
    }
    return new Book(store, document, shelf);
}

// value: what one store does with its rows when a name its keys or its documents hold becomes another: the move a
// rekey runs for it. The brick that keeps the store owns its carry, since it alone knows where its keys and its
// documents hold the name.
export type Carry = (from: string, to: string) => Move;

// value: the carry of a store keyed by the name alone: its row at from moves to to, its document as it is.
export function keyed(store: string): Carry {
    return (from, to) => ({ row: (key, document) => [to, document, key === from], store });
}

// invariant: a rekey is planned before any row is written: every row of every store named is offered to its move once,
// and a move that fails refuses the whole step. A row moved off its key leaves it, and a row that lands on a key a row
// left in place keeps, or that another moved row lands on too, refuses the whole step, `held`. A store is named once.
// The plan answers the rows to delete, then the rows to write, which an adapter applies in one step.
export function planned(
    moves: readonly Move[],
    list: (store: string) => readonly Row[],
): readonly [gone: Row[], written: Row[]] {
    const stores = new Set<string>();
    const gone: Row[] = [];
    const written: Row[] = [];
    for (const move of moves) {
        if (stores.has(move.store)) {
            throw new Error(`a rekey names the store ${move.store} twice`);
        }
        stores.add(move.store);
        const left = new Set<string>();
        const landing = new Set<string>();
        const into: Row[] = [];
        for (const row of list(move.store)) {
            const [to, next, moved] = move.row(row.key, row.document.slice());
            if (!moved) {
                left.add(row.key);
                continue;
            }
            if (landing.has(to)) {
                throw held.of(`${move.store}/${to}`);
            }
            landing.add(to);
            if (to !== row.key) {
                gone.push({ document: new Uint8Array(), key: row.key, store: move.store });
            }
            into.push({ document: next, key: to, store: move.store });
        }
        const stays = into.find((row) => left.has(row.key));
        if (stays !== undefined) {
            throw held.of(`${move.store}/${stays.key}`);
        }
        written.push(...into);
    }
    return [gone, written];
}
