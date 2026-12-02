import type { Database } from 'bun:sqlite';

import { unopened } from '../../../contract/memory.ts';
import type { Found, Place } from '../../../contract/memory.ts';
import { checked, companions, file, owned, unfolded, unmoved } from './checks.ts';
import { disk } from './driver.ts';
import type { Driver } from './driver.ts';
import { shapeOf } from './rows.ts';
import { Shelf } from './sqlite.ts';
import { refusedUnless } from './stamp.ts';
import type { Shape } from './stamp.ts';

function judged(database: Database): Shape {
    try {
        database.run('PRAGMA trusted_schema = OFF');
        database.run('PRAGMA query_only = 1');
        return shapeOf(database);
    } catch (error) {
        throw unopened.because(file, error);
    }
}

// value: whether a memory read with no engine holds rows: none when its file was made and never given its table, by
// an engine ended before.
async function readable(
    database: Database,
    place: Place,
    opened: Found,
    stamp: number,
): Promise<boolean> {
    const shape = judged(database);
    await unmoved(place, opened);
    refusedUnless(shape, stamp);
    if (shape.objects === 0) {
        return false;
    }
    for (const name of companions) {
        await owned(place, name, true);
    }
    await unfolded(place);
    return true;
}

async function standing(place: Place): Promise<Found | undefined> {
    try {
        return await place.at(file);
    } catch (error) {
        throw unopened.because(file, error);
    }
}

// invariant: with no engine, the memory is read and never written: it is opened read-only and immutable, by the path
// its reader holds its folder at, after the same checks as the engine's opening, on one connection, and the file is
// read again through the descriptor once open. Immutable, the database takes no lock and makes no companion, which
// holds because the reader holds the engine's lock, so no writer runs; a log of writes an engine ended before folding
// in is refused, before the opening and after it, since only the engine folds it in. A folder with no memory in it
// reads as nothing, and nothing is made there; a memory of any shape but the one of the stamp it is handed is refused.
// Found answers false for no memory.
export async function read(
    place: Place,
    stamp: number,
    driver: Driver = disk,
): Promise<readonly [shelf: Shelf | undefined, found: boolean]> {
    await checked(place, 'reader');
    const opened = await standing(place);
    if (opened === undefined) {
        return [undefined, false];
    }
    await unfolded(place);
    let database: Database;
    try {
        database = driver.open(place, file, 'read');
    } catch (error) {
        throw unopened.because(file, error);
    }
    let found = false;
    try {
        found = await readable(database, place, opened, stamp);
    } finally {
        if (!found) {
            database.close(false);
        }
    }
    return found ? [new Shelf(database), true] : [undefined, false];
}
