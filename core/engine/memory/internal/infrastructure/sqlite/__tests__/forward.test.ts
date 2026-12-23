import { Database } from 'bun:sqlite';
import { chmodSync, lstatSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../../kernel/failure/failure.ts';
import { foreign, otherShape, unmigrated, unopened } from '../../../../contract/memory.ts';
import type { Place } from '../../../../contract/memory.ts';
import type { Release, Rows, Step } from '../../../domain/releases.ts';
import { disk } from '../driver.ts';
import { copied, copyOf, fillingOf, forwarded, freeAt, stamped } from '../forward.ts';
import { file, open, Shelf } from '../sqlite.ts';
import { clockedAt, held, names, outside, rowsIn, shapeOf } from './__setup__/held.ts';
import { ran } from './__setup__/killed.ts';
import { refusing } from './__setup__/refusing.ts';
import { between, earlier, kept, later, ledger, made, toC } from './__setup__/released.ts';

const context = background();
const decoder = new TextDecoder();
const writer = join(import.meta.dir, '__fixtures__/writer.ts');

// value: the code of the failure an act threw, empty when it threw none.
async function code(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return failure(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

// value: every row a shelf holds, as `store/key=document`, the shelf closed after.
async function rowsOf(shelf: Shelf): Promise<readonly string[]> {
    const rows = await shelf.all(context);
    await shelf.close();
    return rows.map((row) => `${row.store}/${row.key}=${decoder.decode(row.document)}`);
}

async function opened(place: Place, stamp: number, releases: readonly Release[]): Promise<Shelf> {
    return await open(place, stamp, disk, releases);
}

function copies(dir: string): readonly string[] {
    return readdirSync(dir).filter((name) => name.endsWith('.bak'));
}

// value: the time a proof keeps its copy at, so the names of the copy are known before it is made.
const keptAt = new Date(Date.UTC(2026, 11, 6, 10, 15, 0));

// value: a memory opened to write, nothing judged, as an opener holds it before its step.
function connected(place: Place): Shelf {
    return new Shelf(disk.open(place, file, 'write'));
}

// value: C's step as an asynchronous one: it moves the rows, then answers a promise.
const halfway = (async (rows: Rows) => {
    toC(rows);
    await Promise.resolve();
}) as Step;

// value: a database another program made at a path, at 0600, holding a table of its own and one row.
function theirs(path: string): Buffer {
    const other = new Database(path, { create: true });
    other.run('CREATE TABLE theirs (word TEXT)');
    other.run("INSERT INTO theirs VALUES ('mine')");
    other.close(false);
    chmodSync(path, 0o600);
    return readFileSync(path);
}

// value: how many objects the schema of a database file holds, read from outside.
function objectsIn(path: string): number {
    return outside(
        path,
        (database) =>
            database
                .query<{ objects: number }, []>('SELECT count(*) AS objects FROM sqlite_schema')
                .get()?.objects ?? -1,
    );
}

describe('forward', () => {
    test('a copy is named for the shape of the memory it holds and the time it was kept, in UTC, to the second', () => {
        // Given - a time
        const at = new Date(Date.UTC(2026, 11, 6, 10, 15, 0, 482));

        // Then - its words and the name of a copy kept then
        expect([stamped(at), copyOf(21, at)]).toStrictEqual([
            '20261206T101500Z',
            'memory.db.shape-21.20261206T101500Z.bak',
        ]);
    });

    // invariant: the last release opens a memory of an earlier one by bringing it forward through every release
    // between, in one step, after a copy of it as it was is kept beside it at 0600, named for its shape.
    test('a memory of an earlier release is copied, then brought through every release between to the last in one step', async () => {
        // Given - a memory release A made and closed
        const { dir, place } = held();
        await made(place, earlier);

        // When - the release C opens it
        const shelf = await opened(place, later, ledger());
        const attached = shelf.database
            .query<{ name: string }, []>('PRAGMA database_list')
            .all()
            .map((one) => one.name);
        const rows = await rowsOf(shelf);
        const [name = 'none'] = copies(dir);
        const copy = join(dir, name);

        // Then - C's stamp and rows, the memory alone on its connection, and one copy of A's stamp and rows, at 0600
        expect([shapeOf(join(dir, file)), rows, attached]).toStrictEqual([
            later,
            ['probe.moved/k1=one+b+c', 'probe.moved/k2=two+b+c'],
            ['main'],
        ]);
        expect(name).toMatch(/^memory\.db\.shape-21\.\d{8}T\d{6}Z\.bak$/u);
        expect([lstatSync(copy).mode % 0o1000, shapeOf(copy), rowsIn(copy)]).toStrictEqual([
            0o600,
            earlier,
            kept,
        ]);
        expect(names(dir)).toBe(`${file} ${name}`);
    });

    test('a step that throws leaves the memory as it was, to the byte, keeps the copy, and refuses as unmigrated', async () => {
        // Given - a memory release A made, and a release C whose step throws
        const { dir, place } = held();
        await made(place, earlier);
        const bytes = readFileSync(join(dir, file));
        const broken = ledger(() => {
            throw new Error('the step of C broke');
        });

        // When - the release C opens it
        const refused = await code(async () => await opened(place, later, broken));

        // Then - it is refused as unmigrated, its file is A's to the byte, and the copy is kept
        expect(refused).toBe(unmigrated.code);
        expect(readFileSync(join(dir, file)).equals(bytes)).toBe(true);
        expect([shapeOf(join(dir, file)), rowsIn(join(dir, file))]).toStrictEqual([earlier, kept]);
        expect(copies(dir)).toHaveLength(1);
    });

    // invariant: a build that is not the ledger's head brings nothing forward, so a memory of an earlier release is
    // refused and left as it was, like one of a later release.
    test.each([
        ['an earlier release opened by a build of development', earlier, 99],
        ['an earlier release opened by a release that is not the last', earlier, between],
        ['a later release opened by an earlier one', later, between],
    ])(
        'a memory no step brings forward is refused, every byte as it was: %s',
        async (_, memory, build) => {
            // Given - a memory made at a stamp
            const { dir, place } = held();
            await made(place, memory);
            const listed = names(dir);
            const bytes = readFileSync(join(dir, file));

            // When - a build of another stamp opens it
            const refused = await code(async () => await opened(place, build, ledger()));

            // Then - it is refused as of another shape, and the folder is as it was
            expect(refused).toBe(otherShape.code);
            expect([readFileSync(join(dir, file)).equals(bytes), names(dir)]).toStrictEqual([
                true,
                listed,
            ]);
        },
    );

    test('a release killed with no warning inside the step that brings the memory forward leaves it at its release', async () => {
        // Given - a memory release A made, its bytes, and the release C killed inside its step
        const { dir, place } = held();
        await made(place, earlier);
        const bytes = readFileSync(join(dir, file));
        const reached = await ran(writer, dir, 'migrating');
        const untouched = readFileSync(join(dir, file)).equals(bytes);

        // When - the release A opens it again
        const rows = await rowsOf(await open(place, earlier));
        const integrity = outside(
            join(dir, file),
            (database) =>
                database.query<{ integrity_check: string }, []>('PRAGMA integrity_check').get()
                    ?.integrity_check,
        );

        // Then - nothing of the step landed: A's bytes before the opening, A's rows and stamp after it, whole
        expect([reached, untouched]).toStrictEqual([true, true]);
        expect([shapeOf(join(dir, file)), rows, integrity]).toStrictEqual([earlier, kept, 'ok']);
    }, 60_000);

    // invariant: the stamp of the last release lands in the step that brings the rows forward, so a memory is never
    // left with its rows moved under the stamp of its release, which the next opening would move again.
    test('a stamp the disk refuses leaves the rows of the memory as they were, under its release', async () => {
        // Given - a memory release A made, and a disk that refuses the stamp of C
        const { dir, place } = held();
        await made(place, earlier);
        const driver = refusing(`PRAGMA user_version = ${String(later)}`);

        // When - the release C opens it
        const refused = await code(async () => await open(place, later, driver, ledger()));

        // Then - it is not opened, and the memory holds A's stamp and A's rows
        expect(refused).toBe(unopened.code);
        expect([shapeOf(join(dir, file)), rowsIn(join(dir, file))]).toStrictEqual([earlier, kept]);
    });

    // invariant: a copy is filled under a name of its own and lands at its name whole, in one step, or not at all: a
    // copy the disk refused halfway leaves no file at the name of a copy, and the file it was filled in holds nothing.
    test('a copy the disk refuses halfway leaves no copy, an empty file under the name it was filled under, and the memory as it was', async () => {
        // Given - a memory release A made, its bytes, and a disk that refuses the stamp of the copy
        const { dir, place } = held();
        await made(place, earlier);
        const bytes = readFileSync(join(dir, file));
        const driver = refusing('PRAGMA copy.user_version');

        // When - the release C opens it
        const refused = await code(async () => await open(place, later, driver, ledger()));
        const filled = readdirSync(dir).filter((name) => name.endsWith('.filling'));

        // Then - it is not opened, no copy stands, the file filled holds no table, and the memory is A's to the byte
        expect([refused, copies(dir), filled.length]).toStrictEqual([unopened.code, [], 1]);
        expect(objectsIn(join(dir, filled[0] ?? 'none'))).toBe(0);
        expect(readFileSync(join(dir, file)).equals(bytes)).toBe(true);
    });

    // invariant: the copy is filled only in a file made where nothing stood: a file of another program at the name it
    // is filled under, holding anything, is refused and left as it is.
    test('a database of another program at the name the copy is filled under is refused, every byte of it as it was', async () => {
        // Given - a memory release A made, and another program's database at the name its copy is filled under
        const { dir, place } = held();
        await made(place, earlier);
        const filling = join(dir, fillingOf(earlier, keptAt));
        const bytes = theirs(filling);
        const shelf = connected(place);

        // When - the copy is kept
        const refused = await code(async () => await copied(shelf, place, earlier, keptAt));
        await shelf.close();

        // Then - it is not opened, the other database is as it was, and no copy stands
        expect([refused, readFileSync(filling).equals(bytes), copies(dir)]).toStrictEqual([
            unopened.code,
            true,
            [],
        ]);
    });

    test("a file not of the memory's own at the name the copy is filled under is refused before anything is written to it", async () => {
        // Given - a memory release A made, and an empty file that others may read at the name its copy is filled under
        const { dir, place } = held();
        await made(place, earlier);
        const filling = join(dir, fillingOf(earlier, keptAt));
        writeFileSync(filling, '');
        chmodSync(filling, 0o644);
        const shelf = connected(place);

        // When - the copy is kept
        const refused = await code(async () => await copied(shelf, place, earlier, keptAt));
        await shelf.close();

        // Then - it is refused as foreign, the file is still empty, and no copy stands
        expect([refused, readFileSync(filling).length, copies(dir)]).toStrictEqual([
            foreign.code,
            0,
            [],
        ]);
    });

    // invariant: a file at the name of the copy means this run kept none: the memory is not opened, nothing is filled,
    // and the words never say a copy was kept.
    test('a file at the name of the copy is not opened over, every byte of it as it was, and nothing is filled', async () => {
        // Given - a memory release A made, and another program's database at the name of its copy
        const { dir, place } = held();
        await made(place, earlier);
        const name = join(dir, copyOf(earlier, keptAt));
        const bytes = theirs(name);
        const listed = names(dir);
        const shelf = connected(place);

        // When - the copy is kept
        const refused = await code(async () => await copied(shelf, place, earlier, keptAt));
        await shelf.close();

        // Then - it is not opened, the other database is as it was, and the folder holds what it held
        expect([refused, readFileSync(name).equals(bytes), names(dir)]).toStrictEqual([
            unopened.code,
            true,
            listed,
        ]);
    });

    test('a copy cut short, or one kept, moves the next copy to the first second with neither, and ten end the search', async () => {
        // Given - a copy cut short at a second, and a whole one at the next
        const { dir, place } = held();
        const second = (after: number): Date => new Date(keptAt.getTime() + after * 1000);
        const lay = (name: string): void => {
            writeFileSync(join(dir, name), 'cut', { mode: 0o600 });
        };
        lay(fillingOf(earlier, keptAt));
        lay(copyOf(earlier, second(1)));

        // When - a free second is looked for, then again with ten taken
        const free = await freeAt(place, earlier, keptAt);
        for (let after = 2; after < 10; after += 1) {
            lay(fillingOf(earlier, second(after)));
        }
        const none = await freeAt(place, earlier, keptAt);

        // Then - it is the third, and then the one asked for, which a copy refuses
        expect([free, none]).toStrictEqual([second(2), keptAt]);
    });

    test('a memory opened again right after its copy was cut short is brought forward, and the cut copy is left as it was', async () => {
        // Given - a memory of an earlier release, and copies of it cut short in this second and the next three
        const { dir, place } = held();
        await made(place, earlier);
        const cut = Array.from({ length: 4 }, (_none, after) =>
            fillingOf(earlier, new Date(keptAt.getTime() + after * 1000)),
        );
        for (const name of cut) {
            writeFileSync(join(dir, name), 'cut', { mode: 0o600 });
        }

        // When - it is opened in that second
        clockedAt(keptAt);
        await rowsOf(await opened(place, later, ledger()));

        // Then - it is forward, one whole copy is kept, and each cut one holds what it held
        expect([
            shapeOf(join(dir, file)),
            copies(dir).length,
            cut.map((name) => readFileSync(join(dir, name), 'utf8')),
        ]).toStrictEqual([later, 1, cut.map(() => 'cut')]);
    });

    // invariant: the copy is of the shape the memory holds inside its step: a memory another opener brought forward
    // since its shape was read is never kept under the stamp it held before.
    test('a memory brought forward since its shape was read is not copied under the stamp it held', async () => {
        // Given - a memory release C made, and an opener that read it as release A
        const { dir, place } = held();
        await made(place, later);
        const shelf = connected(place);

        // When - the copy of release A is kept
        const refused = await code(async () => await copied(shelf, place, earlier, keptAt));
        await shelf.close();

        // Then - it is not opened, and no copy stands
        expect([refused, copies(dir)]).toStrictEqual([unopened.code, []]);
    });

    // invariant: a memory another opener brought forward between the reading of its shape and the step is opened as
    // it is: no step runs twice.
    test('a memory another opener brought forward first is opened as it is, no step run again', async () => {
        // Given - a memory release A made, an opener that read it as release A, and another that brought it to C
        const { dir, place } = held();
        await made(place, earlier);
        const shelf = connected(place);
        const other = await opened(place, later, ledger());
        await other.close();
        const again = ledger(() => {
            throw new Error('the step of C ran twice');
        });

        // When - the first brings it forward
        forwarded(shelf, earlier, later, again);
        const rows = await rowsOf(shelf);

        // Then - it holds C's stamp and the rows C made once
        expect([shapeOf(join(dir, file)), rows]).toStrictEqual([
            later,
            ['probe.moved/k1=one+b+c', 'probe.moved/k2=two+b+c'],
        ]);
    });

    // invariant: a step is synchronous and returns nothing: a step that returns anything, as an asynchronous one does
    // before its work ends, is refused inside the step, which lands nothing.
    test('a step that returns something is refused as unmigrated, the memory as it was, to the byte', async () => {
        // Given - a memory release A made, and a release C whose step moves rows, then answers a promise
        const { dir, place } = held();
        await made(place, earlier);
        const bytes = readFileSync(join(dir, file));

        // When - the release C opens it
        const refused = await code(async () => await opened(place, later, ledger(halfway)));

        // Then - it is refused as unmigrated, and its file is A's to the byte
        expect(refused).toBe(unmigrated.code);
        expect(readFileSync(join(dir, file)).equals(bytes)).toBe(true);
    });
});
