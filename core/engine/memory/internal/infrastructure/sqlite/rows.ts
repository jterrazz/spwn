import type { Database } from 'bun:sqlite';

import { damaged } from '../../../../../kernel/record/record.ts';
import type { Row } from '../../../../../kernel/record/record.ts';
import type { Rows } from '../../domain/releases.ts';

// value: the one statement each act of the memory runs; a row's store and key are read as their bytes, so a name that
// is no UTF-8 is never read as another.
export const statements = {
    all: 'SELECT CAST(store AS BLOB) AS store, CAST(key AS BLOB) AS key, document FROM row ORDER BY store, key',
    delete: 'DELETE FROM row WHERE store = ? AND key = ?',
    get: 'SELECT document FROM row WHERE store = ? AND key = ?',
    keys: "SELECT CAST(store AS BLOB) AS store, CAST(key AS BLOB) AS key, typeof(document) IN ('integer', 'real') AS numeric FROM row WHERE store = ? ORDER BY key",
    list: 'SELECT CAST(store AS BLOB) AS store, CAST(key AS BLOB) AS key, document FROM row WHERE store = ? ORDER BY key',
    table: 'CREATE TABLE row (store TEXT NOT NULL, key TEXT NOT NULL, document BLOB NOT NULL, PRIMARY KEY (store, key)) WITHOUT ROWID',
    objects: 'SELECT count(*) AS objects FROM sqlite_schema',
    upsert: 'INSERT INTO row (store, key, document) VALUES (?, ?, ?) ON CONFLICT (store, key) DO UPDATE SET document = excluded.document',
} as const;

// value: a row as the database answers it, its store and its key as their bytes.
export type Kept = {
    readonly document: Uint8Array;
    readonly key: Uint8Array;
    readonly store: Uint8Array;
};

const strict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function hex(bytes: Uint8Array): string {
    return Buffer.from(bytes).toString('hex');
}

type Names = Pick<Kept, 'key' | 'store'>;

function invalid(row: Names): Error {
    return damaged.of(
        `${hex(row.store)}/${hex(row.key)}: a store or a key that is no UTF-8, written by no build of this program`,
    );
}

// invariant: report the bytes SQLite matched, even when its collation accepts another spelling.
function decoded<T>(row: Names, read: (key: string, store: string) => T): T {
    try {
        return read(strict.decode(row.key), strict.decode(row.store));
    } catch {
        throw invalid(row);
    }
}

export function keysIn(database: Database, store: string): string[] {
    const rows = database.query<Names & { numeric: number }, [string]>(statements.keys).all(store);
    return rows.map((row) => {
        // invariant: SQLite accepts a number in a BLOB column. A listing refuses it at document.slice().
        if (row.numeric === 1) {
            throw invalid(row);
        }
        return decoded(row, (key) => key);
    });
}

// invariant: each document is copied as it goes out.
export function named(rows: readonly Kept[]): Row[] {
    return rows.map((row) =>
        decoded(row, (key, store) => ({ document: row.document.slice(), key, store })),
    );
}

// value: the rows of the memory read and written on one connection, inside whatever step it is in.
export function rowsOf(database: Database): Rows {
    return {
        all: () => named(database.query<Kept, []>(statements.all).all()),
        delete: (store, key) => {
            database.run(statements.delete, [store, key]);
        },
        list: (store) => named(database.query<Kept, [string]>(statements.list).all(store)),
        put: (store, key, document) => {
            database.run(statements.upsert, [store, key, document]);
        },
    };
}

// value: the columns of the one table of rows, as the database lists them: name, type, whether it may be null, and its
// place in the primary key.
const columns = [
    { name: 'store', notnull: 1, pk: 1, type: 'TEXT' },
    { name: 'key', notnull: 1, pk: 2, type: 'TEXT' },
    { name: 'document', notnull: 1, pk: 0, type: 'BLOB' },
];

// value: the stamp of the shape a memory holds, how many objects its schema holds, a table, an index, a view or a
// trigger, none for a file made and never given its table, and whether those objects are the one table of rows and
// nothing else.
export function shapeOf(database: Database): {
    readonly formed: boolean;
    readonly number: number;
    readonly objects: number;
} {
    const shape = database.query<{ user_version: number }, []>('PRAGMA user_version').get();
    const objects = database.query<{ objects: number }, []>(statements.objects).get()?.objects ?? 0;
    const listed = database
        .query<{ name: string; notnull: number; pk: number; type: string }, []>(
            'SELECT name, "notnull", pk, type FROM pragma_table_info(\'row\')',
        )
        .all();
    return {
        formed: objects === 1 && JSON.stringify(listed) === JSON.stringify(columns),
        number: shape?.user_version ?? 0,
        objects,
    };
}
