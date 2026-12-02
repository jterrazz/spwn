import { constants, Database } from 'bun:sqlite';

import type { Place } from '../../../contract/memory.ts';

// value: how the memory reaches the database of a file at a bare name of its place: opened to write it, or opened to
// read it alone, immutable, so the read takes no lock and makes nothing beside it; and a copy of it, written whole
// into the file at another bare name, which is made and empty.
export type Driver = {
    readonly copy: (database: Database, place: Place, name: string) => void;
    readonly open: (place: Place, name: string, how: 'read' | 'write') => Database;
};

// value: a path as SQLite's address of a file, its `%`, `?` and `#` escaped.
function addressed(path: string): string {
    return path.replaceAll('%', '%25').replaceAll('?', '%3f').replaceAll('#', '%23');
}

// value: the two flags of a read: read-only, and the name read as an address, which carries `immutable`.
const reading = constants.SQLITE_OPEN_READONLY + constants.SQLITE_OPEN_URI;

// value: the one driver a shipped program composes: the database of `bun:sqlite` on the file the place's path names.
export const disk: Driver = {
    copy: (database, place, name) => {
        database.run('VACUUM INTO ?', [`${place.path}/${name}`]);
    },
    open: (place, name, how) =>
        how === 'write'
            ? new Database(`${place.path}/${name}`, {
                  create: false,
                  readwrite: true,
                  strict: true,
              })
            : new Database(
                  `file:${addressed(`${place.path}/${name}`)}?mode=ro&immutable=1`,
                  reading,
              ),
};
