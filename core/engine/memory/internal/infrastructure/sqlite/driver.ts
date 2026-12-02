import { constants, Database } from 'bun:sqlite';

import type { Place } from '../../../contract/memory.ts';

// value: how the memory reaches the database of a file at a bare name of its place: opened to write it; opened to read
// it alone, immutable, so the read takes no lock and makes nothing beside it; opened to judge it, read-only but with
// the log beside it read, so a memory never written by this build is read as it is and nothing of it is folded in.
export type Driver = {
    readonly open: (place: Place, name: string, how: 'judge' | 'read' | 'write') => Database;
};

// value: a path as SQLite's address of a file, its `%`, `?` and `#` escaped.
function addressed(path: string): string {
    return path.replaceAll('%', '%25').replaceAll('?', '%3f').replaceAll('#', '%23');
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
    open: (place, name, how) => opened(`${place.path}/${name}`, how),
};
