import type { Database } from 'bun:sqlite';

import { foreign, unmigrated, unopened } from '../../../contract/memory.ts';
import type { Place } from '../../../contract/memory.ts';
import { stepsFrom } from '../../domain/releases.ts';
import type { Release, Rows } from '../../domain/releases.ts';
import { file, made, owned, standing } from './checks.ts';
import { rowsOf, shapeOf, statements } from './rows.ts';
import { refusedUnless, shaped } from './stamp.ts';

// value: the memory's one connection, and its one step, begun immediate.
type Shelf = { readonly database: Database; readonly step: (change: () => void) => void };

// value: a time as the name of a copy says it, in UTC, to the second: `20261206T101500Z`, as the app names the memory
// it sets aside (`apps/desktop/native/src/refusal.rs`, `stamped`).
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

// value: the name the copy is filled under until it is whole, so a copy cut short is never taken for one.
export function fillingOf(from: number, at: Date): string {
    return `${file}.shape-${String(from)}.${stamped(at)}.filling`;
}

// value: how many seconds from now are looked at for one where a copy can be kept.
const seconds = 10;

// value: the first second from a time on at which nothing stands under either name of a copy, so a copy cut short a
// moment ago is left as it is and refuses no other; the time itself when none is free, which the copy then refuses.
export async function freeAt(place: Place, from: number, at: Date): Promise<Date> {
    for (let after = 0; after < seconds; after += 1) {
        const next = new Date(at.getTime() + after * 1000);
        const copy = await standing(place, copyOf(from, next));
        if (copy === undefined && (await standing(place, fillingOf(from, next))) === undefined) {
            return next;
        }
    }
    return at;
}

// value: the file the copy is filled in, made through the place at 0600 where nothing stands, with nothing at the name
// of the copy: a file at that name means this run keeps no copy, and the memory is not opened; a link, a file not the
// memory's own or a file that already holds anything at the name it is filled under is refused, and left as it is.
async function emptyCopy(place: Place, name: string, filling: string): Promise<void> {
    if ((await standing(place, name)) !== undefined) {
        throw unopened.of(`${name}: a file already stands at the name of the copy`);
    }
    const found = await made(place, filling);
    if (found === 'link') {
        throw foreign.of(`${filling}: a link`);
    }
    await owned(place, filling, false);
    if (found.size > 0) {
        throw unopened.of(`${filling}: a file already stands at the name the copy is filled under`);
    }
}

// value: the copy filled on the memory's connection, in one step that reads the memory's shape again inside it and
// stops when it is no longer the one the copy is named for, as when another opener brought it forward first.
function filled(shelf: Shelf, from: number): void {
    const { database } = shelf;
    shelf.step(() => {
        const shape = shapeOf(database);
        if (shape.number !== from) {
            throw unopened.of(
                `${file}: shape ${String(shape.number)} since it was read as ${String(from)}, so no copy of it is kept`,
            );
        }
        database.run(statements.table.replace('CREATE TABLE row', 'CREATE TABLE copy.row'));
        database.run('INSERT INTO copy.row SELECT store, key, document FROM main.row');
        database.run(`PRAGMA copy.user_version = ${String(from)}`);
    });
}

// invariant: before a memory is brought forward, a copy of it as it is is kept beside it: filled in a file made at 0600
// where nothing stood, under a name of its own, on the memory's own connection, the table of rows, every row, and the
// stamp of its release, in one step that reaches the disk; then checked again as the memory's own file and renamed to
// the name of the copy, never over anything. A copy cut short is never at the name of a copy. The memory itself is read
// and not written.
export async function copied(shelf: Shelf, place: Place, from: number, at: Date): Promise<string> {
    const [name, filling] = [copyOf(from, at), fillingOf(from, at)];
    await emptyCopy(place, name, filling);
    const { database } = shelf;
    try {
        database.run('ATTACH DATABASE ? AS copy', [`${place.path}/${filling}`]);
    } catch (error) {
        throw unopened.because(filling, error);
    }
    try {
        database.run('PRAGMA copy.synchronous = FULL');
        filled(shelf, from);
    } catch (error) {
        throw unopened.because(filling, error);
    } finally {
        database.run('DETACH DATABASE copy');
    }
    await owned(place, filling, false);
    try {
        await place.renamed(filling, name);
    } catch (error) {
        throw unopened.because(name, error);
    }
    return name;
}

// invariant: a step of a release is synchronous and returns nothing: one that returns anything, as an asynchronous one
// does before its work ends, is refused inside the step that brings the memory forward, so nothing of it lands.
function ran(step: (rows: Rows) => unknown, rows: Rows): void {
    if (step(rows) !== undefined) {
        throw new TypeError(
            'a step of a release returned something: a step is synchronous and returns nothing',
        );
    }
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
                ran(step, rows);
            }
        } catch (error) {
            throw unmigrated.because(file, error);
        }
        shaped(database, stamp);
    });
}
