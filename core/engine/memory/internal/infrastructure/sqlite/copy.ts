import type { Database } from 'bun:sqlite';

import { unopened } from '../../../contract/memory.ts';
import type { Place } from '../../../contract/memory.ts';
import { before, made, owned } from './checks.ts';
import type { Driver } from './driver.ts';

// value: the names the database keeps beside a file, each a sign that a write to it was never finished.
function besideOf(name: string): readonly string[] {
    return [`${name}-journal`, `${name}-wal`, `${name}-shm`];
}

async function standing(place: Place, name: string): Promise<boolean> {
    try {
        return (await place.at(name)) !== undefined;
    } catch (error) {
        throw unopened.because(name, error);
    }
}

function rowsIn(database: Database): number {
    return (
        database.query<{ rows: number }, []>('SELECT count(*) AS rows FROM row').get()?.rows ?? -1
    );
}

// invariant: a copy kept is whole: nothing beside it of a write never finished, and it holds the shape it is named
// for and as many rows as the memory; one that cannot be read is not whole.
async function whole(
    memory: Database,
    driver: Driver,
    place: Place,
    number: number,
): Promise<boolean> {
    const name = before(number);
    for (const one of besideOf(name)) {
        if (await standing(place, one)) {
            return false;
        }
    }
    let copy: Database | undefined;
    try {
        copy = driver.open(place, name, 'read');
        const shape = copy.query<{ user_version: number }, []>('PRAGMA user_version').get();
        return shape?.user_version === number && rowsIn(copy) === rowsIn(memory);
    } catch {
        return false;
    } finally {
        copy?.close(false);
    }
}

async function cleared(place: Place, names: readonly string[]): Promise<void> {
    for (const name of names) {
        if (await standing(place, name)) {
            try {
                await place.removed(name);
            } catch (error) {
                throw unopened.because(name, error);
            }
        }
    }
}

// invariant: the copy of a memory before a chain runs is made once per shape, beside it, and only ever stands whole at
// its name: it is written under a name of its own, made through the place at 0600, in one step that reaches the disk,
// then moved to its name and the folder's names written to the disk. A copy already there is kept when it is whole,
// and made again otherwise, with whatever an unfinished one left beside it; until it stands whole, no step runs.
export async function copiedBefore(
    memory: Database,
    driver: Driver,
    place: Place,
    number: number,
): Promise<void> {
    const name = before(number);
    const making = `${name}.making`;
    const leftovers = [making, ...besideOf(making), ...besideOf(name)];
    for (const one of [name, ...leftovers]) {
        await owned(place, one, true);
    }
    if ((await standing(place, name)) && (await whole(memory, driver, place, number))) {
        return;
    }
    await cleared(place, leftovers);
    if ((await made(place, making)) === 'link') {
        throw unopened.of(`${making}: a link`);
    }
    try {
        driver.copy(memory, place, making);
    } catch (error) {
        throw unopened.because(name, error);
    }
    await owned(place, making, false);
    try {
        await place.moved(making, name);
        await place.synced();
    } catch (error) {
        throw unopened.because(name, error);
    }
    await owned(place, name, false);
}
