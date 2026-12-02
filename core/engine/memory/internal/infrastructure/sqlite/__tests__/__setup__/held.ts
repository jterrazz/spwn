import { Database, constants } from 'bun:sqlite';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Place } from '../../../../../contract/memory.ts';
import { placeOf } from './place.ts';

export { placeOf } from './place.ts';

// value: every folder a proof made, removed after it.
const made: string[] = [];

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: a fresh folder of the proof's own, removed after it, read through no link.
export function scratch(): string {
    const folder = mkdtempSync(join(realpathSync(tmpdir()), 'memory-'));
    made.push(folder);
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

// value: the number of the shape a memory holds, read from outside, immutable, so the read makes nothing.
export function shapeOf(path: string): number {
    const database = new Database(
        `file:${encodeURI(path)}?mode=ro&immutable=1`,
        constants.SQLITE_OPEN_READONLY | constants.SQLITE_OPEN_URI,
    );
    try {
        const row = database.query('PRAGMA user_version').get() as { user_version: number };
        return row.user_version;
    } finally {
        database.close();
    }
}
