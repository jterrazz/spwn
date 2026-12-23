import type { Place } from '../../../contract/memory.ts';
import { file, ownFile } from './checks.ts';
import type { Driver } from './driver.ts';
import { shapeOf } from './rows.ts';

// value: a name a copy is filled under, `fillingOf`, and the stamp it says.
const filling = new RegExp(
    String.raw`^${file.replace('.', String.raw`\.`)}\.shape-(?<stamp>\d+)\.\d{8}T\d{6}Z\.filling$`,
    'u',
);

// value: a file of the memory's own taken away at a name of the folder, nothing when another stands there.
async function removed(place: Place, name: string): Promise<void> {
    const found = await place.at(name);
    if (found !== undefined && ownFile(place, found)) {
        await place.remove(name);
    }
}

// invariant: a cut copy goes only while this process holds the database's own lock on it, which a process that fills
// it holds too, and only when it holds what a copy does: nothing yet, or the table of rows alone at the stamp of its
// name. The lock refused, or a file that is no database, throws, and it is left.
async function sweptOne(driver: Driver, place: Place, name: string, stamp: number): Promise<void> {
    const found = await place.at(name);
    if (found === undefined || !ownFile(place, found)) {
        return;
    }
    const database = driver.open(place, name, 'write');
    try {
        database.run('PRAGMA busy_timeout = 0');
        database.run('BEGIN EXCLUSIVE');
        const { formed, number, objects } = shapeOf(database);
        if ((objects === 0 && number === 0) || (formed && number === stamp)) {
            await removed(place, name);
            await removed(place, `${name}-journal`);
        }
    } finally {
        database.close(false);
    }
}

// invariant: a copy cut short is of no use and as long as the memory, so each opening takes away those an earlier one
// left, by the exact name Spwn gives them; a whole copy never goes. At any doubt a file is left as it is, and no file
// left ever keeps the memory from opening.
export async function swept(driver: Driver, place: Place): Promise<void> {
    const names = await place.names().catch(() => []);
    for (const name of names) {
        const stamp = filling.exec(name)?.groups?.stamp;
        if (stamp !== undefined) {
            await sweptOne(driver, place, name, Number(stamp)).catch(() => undefined);
        }
    }
}
