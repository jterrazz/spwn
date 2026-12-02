import type { Database } from 'bun:sqlite';

import { newer, unopened } from '../../../contract/memory.ts';
import type { Found, Place, Step } from '../../../contract/memory.ts';
import { headOf } from './chain.ts';
import { checked, companions, file, owned, unfolded, unmoved } from './checks.ts';
import { disk } from './driver.ts';
import type { Driver } from './driver.ts';
import { shapeOf } from './rows.ts';
import { Shelf } from './sqlite.ts';

function judged(database: Database): { readonly number: number; readonly tables: number } {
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
    head: number,
): Promise<boolean> {
    const { number, tables } = judged(database);
    await unmoved(place, opened);
    if (number > head) {
        throw newer.of(`${file}: shape ${String(number)}, and this build reads ${String(head)}`);
    }
    if (tables === 0) {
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
// reads as nothing, and nothing is made there; a memory of a newer shape is refused. Found answers false for no
// memory.
export async function read(
    place: Place,
    chain: readonly Step[],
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
        found = await readable(database, place, opened, headOf(chain));
    } finally {
        if (!found) {
            database.close(false);
        }
    }
    return found ? [new Shelf(database), true] : [undefined, false];
}
