import type { Database } from 'bun:sqlite';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { planned } from '../../../../../kernel/record/record.ts';
import type { Move, Row, Shelf as Shelved } from '../../../../../kernel/record/record.ts';
import { newer, stepFailed, unopened } from '../../../contract/memory.ts';
import type { Found, Place, Rows, Step } from '../../../contract/memory.ts';
import { before, checked, companions, file, made, madeMemory, owned, unmoved } from './checks.ts';
import { disk } from './driver.ts';
import type { Driver } from './driver.ts';

export { before, file } from './checks.ts';

// value: the one statement each act of the memory runs, as the oracle runs it.
const statements = {
    all: 'SELECT store, key, document FROM row ORDER BY store, key',
    delete: 'DELETE FROM row WHERE store = ? AND key = ?',
    get: 'SELECT document FROM row WHERE store = ? AND key = ?',
    list: 'SELECT store, key, document FROM row WHERE store = ? ORDER BY key',
    table: 'CREATE TABLE row (store TEXT NOT NULL, key TEXT NOT NULL, document BLOB NOT NULL, PRIMARY KEY (store, key)) WITHOUT ROWID',
    tables: "SELECT count(*) AS tables FROM sqlite_schema WHERE name = 'row'",
    upsert: 'INSERT INTO row (store, key, document) VALUES (?, ?, ?) ON CONFLICT (store, key) DO UPDATE SET document = excluded.document',
} as const;

type Kept = { readonly document: Uint8Array; readonly key: string; readonly store: string };

function copied(rows: readonly Kept[]): Row[] {
    return rows.map((row) => ({ document: row.document.slice(), key: row.key, store: row.store }));
}

// value: the rows of the memory read and written on one connection, inside whatever step it is in.
function rowsOf(database: Database): Rows {
    return {
        delete: (store, key) => {
            database.run(statements.delete, [store, key]);
        },
        list: (store) => copied(database.query<Kept, [string]>(statements.list).all(store)),
        put: (store, key, document) => {
            database.run(statements.upsert, [store, key, document]);
        },
    };
}

// value: the shape a memory holds, and how many tables of rows it has: none for a file made and never given its table.
export function shapeOf(database: Database): { readonly number: number; readonly tables: number } {
    const shape = database.query<{ user_version: number }, []>('PRAGMA user_version').get();
    const counted = database.query<{ tables: number }, []>(statements.tables).get();
    return { number: shape?.user_version ?? 0, tables: counted?.tables ?? 0 };
}

// value: the number of the last step of a chain, the shape it brings a memory to; 0 for no step.
export function headOf(chain: readonly Step[]): number {
    return chain.at(-1)?.number ?? 0;
}

// value: the memory of the engine: one database file, one table of rows.
// invariant: each act runs whole on the one connection before its promise settles, so no other act of the process runs
// between its read and its write: an amend, an empty and a rekey are each one step, and a step is begun immediate, so
// a writer of another process waits for it. A document is copied as it comes in and as it goes out.
export class Shelf implements Shelved {
    readonly database: Database;

    constructor(database: Database) {
        this.database = database;
    }

    async close(): Promise<void> {
        this.database.close(false);
        await Promise.resolve();
    }

    async put(_context: Context, store: string, key: string, document: Uint8Array): Promise<void> {
        this.database.run(statements.upsert, [store, key, document.slice()]);
        await Promise.resolve();
    }

    async get(
        _context: Context,
        store: string,
        key: string,
    ): Promise<readonly [document: Uint8Array, found: boolean]> {
        const found = this.#found(store, key);
        return await Promise.resolve(
            found === undefined ? [new Uint8Array(), false] : [found.slice(), true],
        );
    }

    async list(_context: Context, store: string): Promise<readonly Row[]> {
        return await Promise.resolve(rowsOf(this.database).list(store));
    }

    async all(_context: Context): Promise<readonly Row[]> {
        return await Promise.resolve(copied(this.database.query<Kept, []>(statements.all).all()));
    }

    async delete(_context: Context, store: string, key: string): Promise<void> {
        this.database.run(statements.delete, [store, key]);
        await Promise.resolve();
    }

    async amend(
        _context: Context,
        store: string,
        key: string,
        change: (current: Uint8Array, found: boolean) => Uint8Array,
    ): Promise<void> {
        this.step(() => {
            const found = this.#found(store, key);
            const next = change(found?.slice() ?? new Uint8Array(), found !== undefined);
            this.database.run(statements.upsert, [store, key, next.slice()]);
        });
        await Promise.resolve();
    }

    async rekey(_context: Context, moves: readonly Move[]): Promise<void> {
        this.step(() => {
            const within = rowsOf(this.database);
            const [gone, written] = planned(moves, (store) => within.list(store));
            for (const row of gone) {
                within.delete(row.store, row.key);
            }
            for (const row of written) {
                within.put(row.store, row.key, row.document.slice());
            }
        });
        await Promise.resolve();
    }

    async empty(_context: Context, ...stores: readonly string[]): Promise<void> {
        if (stores.length > 0) {
            const held = stores.map(() => '?').join(', ');
            this.database.run(`DELETE FROM row WHERE store IN (${held})`, [...stores]);
        }
        await Promise.resolve();
    }

    // value: one step, begun immediate: it lands whole, or, when what it runs throws, not at all, and throws that.
    step(change: () => void): void {
        this.database.transaction(change).immediate();
    }

    #found(store: string, key: string): Uint8Array | undefined {
        const found = this.database
            .query<{ document: Uint8Array }, [string, string]>(statements.get)
            .get(store, key);
        return found?.document;
    }
}

// invariant: the copy of a memory before a chain runs is made once per shape, beside it: its file is made through the
// place at 0600, then filled by the database; a copy already there of that shape, filled, is kept as it is.
async function copiedBefore(shelf: Shelf, opening: Opening, number: number): Promise<void> {
    const { driver, place } = opening;
    const name = before(number);
    await owned(place, name, true);
    const found = await made(place, name);
    if (found === 'link') {
        throw unopened.of(`${name}: a link`);
    }
    if (found.size === 0) {
        try {
            driver.copy(shelf.database, place, name);
        } catch (error) {
            throw unopened.because(name, error);
        }
    }
    await owned(place, name, false);
}

// value: the shape a memory is brought to, written in the step that brings it there.
function shaped(database: Database, number: number): void {
    try {
        database.run(`PRAGMA user_version = ${String(number)}`);
    } catch (error) {
        throw unopened.because(file, error);
    }
}

function chained(shelf: Shelf, chain: readonly Step[], number: number): void {
    shelf.step(() => {
        const rows = rowsOf(shelf.database);
        for (const step of chain.filter((one) => one.number > number)) {
            try {
                step.change(rows);
            } catch (error) {
                throw stepFailed.because(`step ${String(step.number)}, ${step.says}`, error);
            }
        }
        shaped(shelf.database, headOf(chain));
    });
}

// value: what an opening is handed: the place, the chain, and the driver of the database.
type Opening = { readonly chain: readonly Step[]; readonly driver: Driver; readonly place: Place };

function journaled(database: Database): { readonly number: number; readonly tables: number } {
    try {
        return shapeOf(database);
    } catch (error) {
        throw unopened.because(file, error);
    }
}

async function ready(shelf: Shelf, opening: Opening, opened: Found): Promise<void> {
    const { chain, place } = opening;
    const head = headOf(chain);
    const { database } = shelf;
    const { number, tables } = journaled(database);
    await unmoved(place, opened);
    if (number > head) {
        throw newer.of(`${file}: shape ${String(number)}, and this build reads ${String(head)}`);
    }
    try {
        database.run('PRAGMA journal_mode = WAL');
    } catch (error) {
        throw unopened.because(file, error);
    }
    for (const name of companions) {
        await owned(place, name, true);
    }
    if (tables === 0) {
        try {
            shelf.step(() => {
                database.run(statements.table);
                shaped(database, head);
            });
        } catch (error) {
            throw unopened.because(file, error);
        }
    } else if (number !== head) {
        await copiedBefore(shelf, opening, number);
        chained(shelf, chain, number);
    }
}

function connected(driver: Driver, place: Place): Database {
    let database: Database | undefined;
    try {
        database = driver.open(place, file, 'write');
        database.run('PRAGMA busy_timeout = 10000');
        database.run('PRAGMA synchronous = FULL');
        database.run('PRAGMA trusted_schema = OFF');
        return database;
    } catch (error) {
        database?.close(false);
        throw unopened.because(file, error);
    }
}

// invariant: the memory is opened in the folder the engine holds by its descriptor, by the path it is held at, and in
// no other. Each file of the memory, and each one the database keeps beside it, is read through the descriptor with no
// link followed, and must be a regular file of its owner alone, with one name; the memory is made through the
// descriptor at 0600 when it is missing, then opened by the path, and read again through the descriptor once open, so
// the file the database opened is the one checked. A memory of a newer shape is refused before anything is written to
// it. Then the chain runs, in one step, on a copy made beside first.
export async function open(
    place: Place,
    chain: readonly Step[],
    driver: Driver = disk,
): Promise<Shelf> {
    await checked(place, 'engine');
    const opened = await madeMemory(place);
    const shelf = new Shelf(connected(driver, place));
    try {
        await ready(shelf, { chain, driver, place }, opened);
    } catch (error) {
        await shelf.close();
        throw error;
    }
    return shelf;
}
