import type { Database } from 'bun:sqlite';

import { foreign, unmigrated, unopened } from '../../../contract/memory.ts';
import type { Place } from '../../../contract/memory.ts';
import { stepsFrom } from '../../domain/releases.ts';
import type { Release } from '../../domain/releases.ts';
import { file, made, owned } from './checks.ts';
import { rowsOf, shapeOf, statements } from './rows.ts';
import { refusedUnless, shaped } from './stamp.ts';

// value: the memory's one connection, and its one step, begun immediate.
type Shelf = { readonly database: Database; readonly step: (change: () => void) => void };

// value: a time as the name of a copy says it, in UTC, to the second: `20261206T101500Z`, as the app names the memory
// it sets aside (`app/desktop/native/src/refusal.rs`, `stamped`).
export function stamped(at: Date): string {
    return at
        .toISOString()
        .replace(/\.\d+Z$/u, 'Z')
        .replaceAll('-', '')
        .replaceAll(':', '');
}

// value: the name of the copy of a memory of a stamp, kept beside it at a time.
export function copyOf(from: number, at: Date): string {
    return `${file}.shape-${String(from)}.${stamped(at)}.bak`;
}

// value: the file of the copy, made through the place at 0600 where nothing stands: a link, a file not the memory's own
// or a file that already holds anything is refused, and left as it is.
async function emptyCopy(place: Place, name: string): Promise<void> {
    const found = await made(place, name);
    if (found === 'link') {
        throw foreign.of(`${name}: a link`);
    }
    await owned(place, name, false);
    if (found.size > 0) {
        throw unmigrated.of(`${name}: a file already stands at the name of the copy`);
    }
}

// invariant: before a memory is brought forward, a copy of it as it is is kept beside it, in a file made at 0600 where
// nothing stood, and filled on the memory's own connection: the table of rows, every row, and the stamp of its release,
// in one step that reaches the disk before the copy is checked again as the memory's own file. The memory itself is
// read and not written.
export async function copied(shelf: Shelf, place: Place, from: number, at: Date): Promise<string> {
    const name = copyOf(from, at);
    await emptyCopy(place, name);
    const { database } = shelf;
    try {
        database.run('ATTACH DATABASE ? AS copy', [`${place.path}/${name}`]);
    } catch (error) {
        throw unopened.because(name, error);
    }
    try {
        database.run('PRAGMA copy.synchronous = FULL');
        shelf.step(() => {
            database.run(statements.table.replace('CREATE TABLE row', 'CREATE TABLE copy.row'));
            database.run('INSERT INTO copy.row SELECT store, key, document FROM main.row');
            database.run(`PRAGMA copy.user_version = ${String(from)}`);
        });
    } catch (error) {
        throw unopened.because(name, error);
    } finally {
        database.run('DETACH DATABASE copy');
    }
    await owned(place, name, false);
    return name;
}

// invariant: a memory of an earlier release is brought forward in one step that reads its shape again inside it: every
// step owed from its release to the last, then the stamp of this build, land whole or not at all. A step that throws
// leaves the memory at its release and refuses as unmigrated; a memory another opener brought forward first is opened
// as it is.
export function forwarded(
    shelf: Shelf,
    from: number,
    stamp: number,
    ledger: readonly Release[],
): void {
    const { database } = shelf;
    shelf.step(() => {
        const shape = shapeOf(database);
        if (shape.number !== from) {
            refusedUnless(shape, stamp, ledger);
            return;
        }
        const rows = rowsOf(database);
        try {
            for (const step of stepsFrom(from, ledger)) {
                step(rows);
            }
        } catch (error) {
            throw unmigrated.because(file, error);
        }
        shaped(database, stamp);
    });
}
