import type { Database } from 'bun:sqlite';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../kernel/failure/failure.ts';
import { planned } from '../../../../../kernel/record/planned.ts';
import type { Move, Row, Shelf as Shelved } from '../../../../../kernel/record/record.ts';
import { unopened } from '../../../contract/memory.ts';
import type { Found, Place } from '../../../contract/memory.ts';
import { releases } from '../../domain/releases.ts';
import type { Release } from '../../domain/releases.ts';
import { checked, companions, file, madeMemory, owned, unmoved } from './checks.ts';
import { disk } from './driver.ts';
import type { Driver } from './driver.ts';
import { copied, forwarded, freeAt } from './forward.ts';
import { keysIn, named, rowsOf, shapeOf, statements } from './rows.ts';
import type { Kept } from './rows.ts';
import { judged, refusedUnless, shaped } from './stamp.ts';
import type { Shape } from './stamp.ts';
import { swept } from './swept.ts';

export { file } from './checks.ts';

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

    async keys(_context: Context, store: string): Promise<readonly string[]> {
        return await Promise.resolve(keysIn(this.database, store));
    }

    async list(_context: Context, store: string): Promise<readonly Row[]> {
        return await Promise.resolve(rowsOf(this.database).list(store));
    }

    async all(_context: Context): Promise<readonly Row[]> {
        return await Promise.resolve(named(this.database.query<Kept, []>(statements.all).all()));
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

function journaled(database: Database): Shape {
    try {
        return shapeOf(database);
    } catch (error) {
        throw unopened.because(file, error);
    }
}

// invariant: a memory made and never given its table is given it, with the stamp of this build, in one step that
// reads its shape again inside it, so a memory another opener gave its table first is judged, never made twice.
function made(shelf: Shelf, stamp: number, ledger: readonly Release[]): void {
    const { database } = shelf;
    shelf.step(() => {
        const shape = shapeOf(database);
        if (shape.objects > 0) {
            refusedUnless(shape, stamp, ledger);
            return;
        }
        database.run(statements.table);
        shaped(database, stamp);
    });
}

// value: an act of the opening whose raw error of the database is said as the memory not opened, and whose failure is
// thrown as it is.
async function said(act: () => unknown): Promise<void> {
    try {
        await act();
    } catch (error) {
        if (failure(error) !== undefined) {
            throw error;
        }
        throw unopened.because(file, error);
    }
}

async function ready(
    shelf: Shelf,
    place: Place,
    built: {
        readonly driver: Driver;
        readonly ledger: readonly Release[];
        readonly stamp: number;
    },
    opened: Found,
): Promise<void> {
    const { database } = shelf;
    const { driver, ledger, stamp } = built;
    const shape = journaled(database);
    await unmoved(place, opened);
    const kind = refusedUnless(shape, stamp, ledger);
    try {
        database.run('PRAGMA journal_mode = WAL');
    } catch (error) {
        throw unopened.because(file, error);
    }
    for (const name of companions) {
        await owned(place, name, true);
    }
    await swept(driver, place);
    if (kind === 'made') {
        await said(() => {
            made(shelf, stamp, ledger);
        });
    }
    if (kind === 'migrated') {
        await said(async () => {
            const at = await freeAt(place, shape.number, new Date());
            await copied(shelf, place, shape.number, at);
        });
        await said(() => {
            forwarded(shelf, shape.number, stamp, ledger);
        });
    }
}

function connected(driver: Driver, place: Place): Database {
    let database: Database | undefined;
    try {
        database = driver.open(place, file, 'write');
        database.run('PRAGMA busy_timeout = 10000');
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
// descriptor at 0600 when it is missing, its shape judged on a connection that writes nothing, then opened by the
// path, and read again through the descriptor once open, so the file the database opened is the one checked. A memory
// of any shape but the one of the stamp it is handed is refused before anything is written to it, unless that stamp
// heads the ledger and the memory is of an earlier release, which is copied, then brought forward; a memory made and
// never given its table is given it, with that stamp. The copies an earlier opening left cut short are swept first.
export async function open(
    place: Place,
    stamp: number,
    driver: Driver = disk,
    ledger: readonly Release[] = releases,
): Promise<Shelf> {
    await checked(place, 'engine');
    const opened = await madeMemory(place);
    await judged(driver, place, stamp, ledger);
    const shelf = new Shelf(connected(driver, place));
    try {
        await ready(shelf, place, { driver, ledger, stamp }, opened);
    } catch (error) {
        await shelf.close();
        throw error;
    }
    return shelf;
}
