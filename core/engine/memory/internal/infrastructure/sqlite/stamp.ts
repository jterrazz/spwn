import type { Database } from 'bun:sqlite';

import { otherShape, unopened } from '../../../contract/memory.ts';
import type { Place } from '../../../contract/memory.ts';
import { file } from './checks.ts';
import type { Driver } from './driver.ts';
import { shapeOf } from './rows.ts';

// value: what a memory says of its shape: the stamp it carries, and how many tables of rows it holds.
export type Shape = { readonly number: number; readonly tables: number };

// invariant: a memory is read only when it carries the stamp of this build, or when it is a file made and never given
// its table, which carries none: every other memory, of a build before or after this one, is refused, and nothing of
// it is read or written.
export function refusedUnless(shape: Shape, stamp: number): void {
    if (shape.number === stamp || (shape.number === 0 && shape.tables === 0)) {
        return;
    }
    throw otherShape.of(
        `${file}: shape ${String(shape.number)}, and this build reads ${String(stamp)}`,
    );
}

// value: the stamp of this build, written in the step that gives a memory its table.
export function shaped(database: Database, stamp: number): void {
    try {
        database.run(`PRAGMA user_version = ${String(stamp)}`);
    } catch (error) {
        throw unopened.because(file, error);
    }
}

function judgedShape(database: Database): Shape {
    try {
        return shapeOf(database);
    } finally {
        database.close(false);
    }
}

// invariant: the shape a memory holds is judged before it is opened to write, on a connection that writes nothing and
// folds nothing in: immutable when no log holds writes beside it, else read-only with that log read. A memory of
// another shape is refused there, every byte of it and of its log left as it was.
export async function judged(driver: Driver, place: Place, stamp: number): Promise<void> {
    let shape: Shape;
    try {
        const log = await place.at(`${file}-wal`);
        const how = log !== undefined && log.size > 0 ? 'judge' : 'read';
        shape = judgedShape(driver.open(place, file, how));
    } catch (error) {
        throw unopened.because(file, error);
    }
    refusedUnless(shape, stamp);
}
