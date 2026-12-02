import { constants, Database } from 'bun:sqlite';

import type { Place } from '../../../contract/memory.ts';

// value: how the memory reaches the database of a file at a bare name of its place: opened to write it; opened to read
// it alone, immutable, so the read takes no lock and makes nothing beside it; opened to judge it, read-only but with
// the log beside it read, so a memory never written by this build is read as it is and nothing of it is folded in; and
// a copy of it, written whole into the file at another bare name, which is made and empty.
export type Driver = {
    readonly copy: (database: Database, place: Place, name: string) => void;
    readonly open: (place: Place, name: string, how: 'judge' | 'read' | 'write') => Database;
};

// value: a path as SQLite's address of a file, its `%`, `?` and `#` escaped.
function addressed(path: string): string {
    return path.replaceAll('%', '%25').replaceAll('?', '%3f').replaceAll('#', '%23');
}

// value: a name of the schema as SQLite quotes it.
function quoted(name: string): string {
    return `"${name.replaceAll('"', '""')}"`;
}

// value: the two flags of a read: read-only, and the name read as an address, which carries `immutable`.
const reading = constants.SQLITE_OPEN_READONLY + constants.SQLITE_OPEN_URI;

// invariant: a database opened to write keeps no log beside it once its last connection closes, on every system: the
// SQLite of macOS keeps its log by default, and the memory's folder holds only what the oracle's leaves. Each commit
// reaches the disk before it answers: `synchronous` full, and on macOS, where a plain flush stops at the drive's cache,
// the full flush for the commits and the checkpoints (a setting the SQLite of Linux reads and ignores).
function written(path: string): Database {
    const database = new Database(path, { create: false, readwrite: true, strict: true });
    database.fileControl(constants.SQLITE_FCNTL_PERSIST_WAL, 0);
    database.run('PRAGMA synchronous = FULL');
    database.run('PRAGMA fullfsync = 1');
    database.run('PRAGMA checkpoint_fullfsync = 1');
    return database;
}

// invariant: the copy is written into the file made for it, never into one the database makes by its own mode, on a
// connection of its own and in ONE step: its schema, every row of every table, read from the memory attached, and its
// shape, or nothing. The SQLite of macOS refuses `VACUUM INTO` a file that exists, even empty.
function copied(database: Database, path: string): void {
    const schema = database
        .query<{ name: string; sql: string; type: string }, []>(
            String.raw`SELECT type, name, sql FROM main.sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite\_%' ESCAPE '\' ORDER BY rowid`,
        )
        .all();
    const shape = database.query<{ user_version: number }, []>('PRAGMA main.user_version').get();
    const copy = written(path);
    try {
        copy.run('ATTACH DATABASE ? AS memory', [database.filename]);
        copy.transaction(() => {
            for (const one of schema) {
                copy.run(one.sql);
            }
            for (const one of schema.filter((each) => each.type === 'table')) {
                const table = quoted(one.name);
                copy.run(`INSERT INTO main.${table} SELECT * FROM memory.${table}`);
            }
            copy.run(`PRAGMA main.user_version = ${String(shape?.user_version ?? 0)}`);
        })();
        copy.run('DETACH DATABASE memory');
    } finally {
        copy.close(false);
    }
}

function opened(path: string, how: 'judge' | 'read' | 'write'): Database {
    if (how === 'write') {
        return written(path);
    }
    return how === 'judge'
        ? new Database(path, { readonly: true })
        : new Database(`file:${addressed(path)}?mode=ro&immutable=1`, reading);
}

// value: the one driver a shipped program composes: the database of `bun:sqlite` on the file the place's path names.
export const disk: Driver = {
    copy: (database, place, name) => {
        copied(database, `${place.path}/${name}`);
    },
    open: (place, name, how) => opened(`${place.path}/${name}`, how),
};
