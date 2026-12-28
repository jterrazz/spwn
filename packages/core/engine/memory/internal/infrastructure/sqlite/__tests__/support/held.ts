import { constants, Database } from 'bun:sqlite';
import { onTestFinished, setSystemTime } from 'bun:test';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Place } from '../../../../../contract/memory.ts';
import { placeOf } from './place.ts';

export { ours, placeOf, theirs } from './place.ts';

// value: the folder of this system's own for what passes, read through no link.
const temporary = realpathSync(tmpdir());

// invariant: the test that asks for a folder removes it as it ends. A hook of this module would run for the first file
// that imports it alone.
// value: a fresh folder of the proof's own, removed after it.
export function scratch(): string {
    const folder = mkdtempSync(join(temporary, 'memory-'));
    onTestFinished(() => {
        rmSync(folder, { force: true, recursive: true });
    });
    return folder;
}

// value: a folder of the engine's own at 0700 in a fresh folder of the proof, held as the engine holds its own.
export function held(): { readonly dir: string; readonly place: Place } {
    const dir = join(scratch(), 'spwn-next');
    mkdirSync(dir, { mode: 0o700 });
    return { dir, place: placeOf(dir) };
}

// value: the names a folder holds, sorted, as one line.
export function names(dir: string): string {
    return readdirSync(dir).toSorted().join(' ');
}

// value: a database read from outside, immutable, so the read makes nothing, handed to what reads it, then closed.
export function outside<T>(path: string, reads: (database: Database) => T): T {
    const database = new Database(
        `file:${encodeURI(path)}?mode=ro&immutable=1`,
        constants.SQLITE_OPEN_READONLY + constants.SQLITE_OPEN_URI,
    );
    try {
        return reads(database);
    } finally {
        database.close();
    }
}

const decoder = new TextDecoder();

// value: every row a database file holds, read from outside, as `store/key=document`.
export function rowsIn(path: string): readonly string[] {
    return outside(path, (database) =>
        database
            .query<{ document: Uint8Array; key: string; store: string }, []>(
                'SELECT store, key, document FROM row ORDER BY store, key',
            )
            .all()
            .map((row) => `${row.store}/${row.key}=${decoder.decode(row.document)}`),
    );
}

// value: the stamp of the shape a memory holds, read from outside.
export function shapeOf(path: string): number {
    return outside(
        path,
        (database) =>
            database.query<{ user_version: number }, []>('PRAGMA user_version').get()
                ?.user_version ?? -1,
    );
}

// value: the clock held at a time until the test ends.
export function clockedAt(at: Date): void {
    setSystemTime(at);
    onTestFinished(() => {
        setSystemTime();
    });
}
