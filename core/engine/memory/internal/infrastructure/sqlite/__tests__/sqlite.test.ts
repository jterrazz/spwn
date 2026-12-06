import { Database } from 'bun:sqlite';
import { createHash } from 'node:crypto';
import {
    chmodSync,
    copyFileSync,
    linkSync,
    lstatSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../../kernel/failure/failure.ts';
import { cases } from '../../../../../../kernel/record/__tests__/__setup__/gatewaytest.ts';
import { closed, foreign, otherShape, unmigrated } from '../../../../contract/memory.ts';
import type { Place } from '../../../../contract/memory.ts';
import { disk } from '../driver.ts';
import { read } from '../read.ts';
import { file, open } from '../sqlite.ts';
import type { Shelf } from '../sqlite.ts';
import { held, names, ours, outside, placeOf, scratch, shapeOf, theirs } from './__setup__/held.ts';
import { after, hundred, ran } from './__setup__/killed.ts';
import { earlier, kept as releasedRows, later, ledger, made, rowsIn } from './__setup__/released.ts';

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const writer = join(import.meta.dir, '__fixtures__/writer.ts');

// value: every shelf a proof opened, closed after it.
const shelves: Shelf[] = [];

afterEach(async () => {
    for (const shelf of shelves.splice(0)) {
        await shelf.close();
    }
});

async function opened(
    place: Place,
    stamp = ours,
    releases?: Parameters<typeof open>[3],
): Promise<Shelf> {
    const shelf = await open(place, stamp, disk, releases);
    shelves.push(shelf);
    return shelf;
}

// value: each file's sha256 and the time its bytes last changed.
function stamped(dir: string, files: readonly string[]): readonly string[] {
    return files.map((name) => {
        const path = join(dir, name);
        const sum = createHash('sha256').update(readFileSync(path)).digest('hex');
        return `${name} ${sum} ${String(statSync(path).mtimeMs)}`;
    });
}

// value: the code of the failure an act threw, empty when it threw none.
async function code(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return failure(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

async function said(shelf: Shelf, store: string, key: string): Promise<string> {
    const [written] = await shelf.get(context, store, key);
    return decoder.decode(written);
}

// value: what a read with no engine answers on a folder, and whether it left the folder holding what it held.
async function readWithNoEngine(dir: string, place: Place): Promise<readonly [string, boolean]> {
    const listed = names(dir);
    const refused = await code(async () => await read(place, ours));
    return [refused, names(dir) === listed];
}

describe('sqlite', () => {
    test.each(cases)('testTheMemoryKeepsTheContractOfAShelf: %s', async (_, check) => {
        // Given - a memory of its own, opened in a fresh folder, handed the case
        const seen = await check(await opened(held().place));

        // Then - it saw what every shelf sees
        expect(seen.got).toStrictEqual(seen.want);
    });

    test('testTheMemoryIsMadeAt0600InItsFolderAndNowhereElse', async () => {
        // Given - a memory opened and written once
        const { dir, place } = held();
        const shelf = await opened(place);
        await shelf.put(context, 'probe.one', 'a', encoder.encode('a'));

        // Then - its file is a regular file at 0600, and nothing was written beside its folder
        const stat = lstatSync(join(dir, file));
        expect([stat.isFile(), stat.mode % 0o1000]).toStrictEqual([true, 0o600]);
        expect(readdirSync(dirname(dir))).toStrictEqual(['spwn-next']);
    });

    // invariant: each refusal leaves what stood at the memory's place as it was, to the byte, and writes nothing
    // through it.
    test.each([
        [
            'a link at the memory',
            (dir: string, other: string) => {
                symlinkSync(other, join(dir, file));
            },
        ],
        [
            'a second name of another file',
            (dir: string, other: string) => {
                linkSync(other, join(dir, file));
            },
        ],
        [
            'a link beside the memory, where the database writes its log',
            (dir: string, other: string) => {
                symlinkSync(other, join(dir, `${file}-wal`));
            },
        ],
        [
            'a link where the database keeps its index of the log',
            (dir: string, other: string) => {
                symlinkSync(other, join(dir, `${file}-shm`));
            },
        ],
        [
            'a memory others may read',
            (dir: string) => {
                writeFileSync(join(dir, file), '', { mode: 0o644 });
            },
        ],
        [
            "a folder at the memory's place",
            (dir: string) => {
                mkdirSync(join(dir, file), { mode: 0o700 });
            },
        ],
    ])('testTheMemoryRefusesWhatStandsAtItsPlaceAndIsNotItsOwn: %s', async (_, planted) => {
        // Given - another program's file, and what stands at the memory's place
        const { dir, place } = held();
        const other = join(scratch(), 'another.db');
        writeFileSync(other, "the bytes of another program's file", { mode: 0o600 });
        planted(dir, other);

        // When - the memory is opened
        const refused = await code(async () => await opened(place));

        // Then - it is refused as foreign, and the other file is as it was
        expect(refused).toBe(foreign.code);
        expect(readFileSync(other, 'utf8')).toBe("the bytes of another program's file");
    });

    test('the memory is refused when the file its name stands for once open is not the one checked', async () => {
        // Given - a place whose memory's name stands for another file once it is read a second time
        const { place } = held();
        let reads = 0;
        const swapped: Place = {
            ...place,
            at: async (name) => {
                const found = await place.at(name);
                reads += name === file ? 1 : 0;
                return found !== undefined && name === file && reads > 1
                    ? { ...found, ino: found.ino + 1n }
                    : found;
            },
        };

        // When - the memory is opened there
        const refused = await code(async () => await opened(swapped));

        // Then - it is refused as foreign
        expect(refused).toBe(foreign.code);
    });

    test('testTheMemoryIsOpenedOnlyInTheFolderTheEngineWorksIn', async () => {
        // Given - a folder held, and an engine whose path leads to another
        const { dir } = held();
        const elsewhere = scratch();

        // When - the memory is opened
        const refused = await code(async () => await opened(placeOf(dir, elsewhere)));

        // Then - it is refused as foreign, and neither folder was written
        expect(refused).toBe(foreign.code);
        expect([readdirSync(dir), readdirSync(elsewhere)]).toStrictEqual([[], []]);
    });

    test('a memory made by this build carries its stamp, and opens again as it was', async () => {
        // Given - a memory made and written once, closed
        const { dir, place } = held();
        const shelf = await open(place, ours);
        await shelf.put(context, 'probe.one', 'a', encoder.encode('a'));
        await shelf.close();

        // When - its stamp is read from outside, and it is opened again
        const shape = shapeOf(join(dir, file));
        const again = await opened(place);

        // Then - it carries the stamp it was made with, and holds its row
        expect([shape, await said(again, 'probe.one', 'a')]).toStrictEqual([ours, 'a']);
    });

    // invariant: no memory but one of this build's stamp is read: a build of another shape, before or after this one,
    // and a memory that holds rows and no stamp, as a build before the stamp wrote it, are refused alike, before
    // anything is written to them, with the one sentence that names the fresh start.
    test.each([
        ['of another stamp', theirs],
        ['holding rows and no stamp', 0],
    ])('testAMemoryOfANewerShapeIsRefusedAndNeverWrittenOver: %s', async (_, stamp) => {
        // Given - a memory written by a build of another shape, closed
        const { dir, place } = held();
        const shelf = await open(place, theirs);
        await shelf.put(context, 'probe.one', 'a', encoder.encode('a'));
        await shelf.close();
        const written = disk.open(place, file, 'write');
        written.run(`PRAGMA user_version = ${String(stamp)}`);
        written.close(false);
        const kept = readFileSync(join(dir, file));

        // When - this build opens it
        let refused: unknown;
        try {
            await opened(place);
        } catch (error) {
            refused = error;
        }
        const named = failure(refused);

        // Then - it is refused as of another shape, naming the fresh start, and its file is as it was
        expect([named?.mode.code, named?.mode.repair]).toStrictEqual([
            otherShape.code,
            'start fresh: quit Spwn, move memory.db out of its folder, and open Spwn again, which makes an empty memory',
        ]);
        expect(readFileSync(join(dir, file)).equals(kept)).toBe(true);
    });

    test('a memory of another shape whose log holds writes is refused with its file and its log as they were', async () => {
        // Given - a memory a build of another shape keeps open, its last writes in its log, copied as it stands
        const written = held();
        const shelf = await open(written.place, theirs);
        await shelf.put(context, 'probe.one', 'a', encoder.encode('in the log'));
        const { dir, place } = held();
        for (const name of [file, `${file}-wal`]) {
            copyFileSync(join(written.dir, name), join(dir, name));
            chmodSync(join(dir, name), 0o600);
        }
        await shelf.close();
        const kept = stamped(dir, [file, `${file}-wal`]);

        // When - this build opens the copy
        const refused = await code(async () => await opened(place));

        // Then - it is refused as of another shape, and neither the file nor its log was written
        expect(refused).toBe(otherShape.code);
        expect(stamped(dir, [file, `${file}-wal`])).toStrictEqual(kept);
    });

    // invariant: a file that holds anything of its own, whatever stamp it carries, is no memory of this build: it is
    // refused with the one sentence of another shape, by the opening and by the read with no engine, and never
    // adopted, written to or answered with a raw error of the database.
    test.each([
        ['a table of its own and no stamp', 'CREATE TABLE notes (said TEXT)', 0],
        ['a table named row of other columns and no stamp', 'CREATE TABLE row (a TEXT)', 0],
        [
            'a table named row of other columns and the stamp of this build',
            'CREATE TABLE row (a TEXT)',
            ours,
        ],
        [
            'an index beside the table of rows, with the stamp of this build',
            'CREATE TABLE row (store TEXT NOT NULL, key TEXT NOT NULL, document BLOB NOT NULL, PRIMARY KEY (store, key)) WITHOUT ROWID; CREATE INDEX beside ON row (document)',
            ours,
        ],
    ])('a foreign file is refused, never adopted: %s', async (_, schema, stamp) => {
        // Given - a file another program made, at the memory's name and at 0600
        const { dir, place } = held();
        const foreigner = new Database(join(dir, file), { create: true });
        foreigner.run(schema);
        foreigner.run(`PRAGMA user_version = ${String(stamp)}`);
        foreigner.close(false);
        chmodSync(join(dir, file), 0o600);
        const kept = readFileSync(join(dir, file));

        // When - this build opens it, and its command line reads it
        const refused = [
            await code(async () => await opened(place)),
            await code(async () => await read(place, ours)),
        ];

        // Then - both refuse it as of another shape, and its file is as it was
        expect(refused).toStrictEqual([otherShape.code, otherShape.code]);
        expect(readFileSync(join(dir, file)).equals(kept)).toBe(true);
    });

    test('two openers of a fresh file with two stamps: one makes the memory, the other is refused, and the file carries the stamp of the first', async () => {
        // Given - a folder with no memory in it
        const { dir, place } = held();

        // When - two builds of two stamps open it at once
        const settled = await Promise.allSettled([open(place, ours), open(place, theirs)]);
        for (const one of settled) {
            if (one.status === 'fulfilled') {
                await one.value.close();
            }
        }
        const made = settled.map((one) => one.status);
        const refused = settled.flatMap((one) =>
            one.status === 'rejected' ? [failure(one.reason)?.mode.code] : [],
        );
        const winner = settled[0]?.status === 'fulfilled' ? ours : theirs;

        // Then - exactly one made it, the other is refused as of another shape, and the file carries the first's stamp
        expect(made.toSorted()).toStrictEqual(['fulfilled', 'rejected']);
        expect(refused).toStrictEqual([otherShape.code]);
        expect(shapeOf(join(dir, file))).toBe(winner);
    });

    // invariant: a reader of the memory while a write is in flight sees it as it was before that write, whole, and
    // waits for nothing; a reader opened read-only from outside writes nothing.
    test('testAReadWhileAWriteIsInFlightSeesTheMemoryBeforeIt', async () => {
        // Given - a row written
        const { dir, place } = held();
        const shelf = await opened(place);
        await shelf.put(context, 'probe.one', 'a', encoder.encode('before'));

        // When - it is amended by a change that reads the memory from outside, and tries to write it, before it answers
        const seen: string[] = [];
        await shelf.amend(context, 'probe.one', 'a', () => {
            const reader = new Database(join(dir, file), { readonly: true });
            const row = reader
                .query<{ bytes: Uint8Array }, []>(
                    "SELECT document AS bytes FROM row WHERE key = 'a'",
                )
                .get();
            seen.push(decoder.decode(row?.bytes));
            try {
                reader.run('DELETE FROM row');
                seen.push('a reader opened read-only wrote');
            } catch {
                seen.push('refused');
            }
            reader.close();
            return encoder.encode('after');
        });
        const landed = await said(shelf, 'probe.one', 'a');

        // Then - the reader saw the row as it was and wrote nothing, and the write landed
        expect(seen).toStrictEqual(['before', 'refused']);
        expect(landed).toBe('after');
    });

    test('testTheWriterThatIsKilled', async () => {
        // Given - the writer the crash proof kills, on a folder of its own
        const { dir, place } = held();

        // When - it is left to run through
        const reached = await ran(writer, dir, 'through');
        const left = await after(dir, place);

        // Then - it wrote every row the proof counts, under its stamp
        expect(reached).toBe(true);
        expect(left).toStrictEqual({ integrity: 'ok', kept: hundred, partial: 0, shape: ours });
    });

    // invariant: a writer killed with no warning, between two writes or inside a step, leaves a memory that opens
    // whole, holding every write it finished and none of the step it was inside; until the engine opens it again, a
    // read with no engine refuses it rather than miss the writes its log holds. The step rewrites the kept rows first,
    // then writes past what the database holds in its cache, so the kill finds the rewritten pages already in the file.
    test.each(['between', 'inside'])(
        'testAWriterKilledWithNoWarningLeavesTheMemoryWhole: %s',
        async (moment) => {
            // Given - a writer killed with no warning at the moment
            const { dir, place } = held();
            const reached = await ran(writer, dir, moment);

            // When - the memory is read with no engine, then opened by the engine
            const reading = await readWithNoEngine(dir, place);
            const left = await after(dir, place);

            // Then - the read is refused and makes nothing, and the engine opens it whole
            expect(reached).toBe(true);
            expect(reading).toStrictEqual([closed.code, true]);
            expect(left).toStrictEqual({
                integrity: 'ok',
                kept: hundred,
                partial: 0,
                shape: ours,
            });
        },
        60_000,
    );

    // invariant: the last release opens a memory of an earlier one by bringing it forward through every release between,
    // in one step, after a copy of it as it was is kept beside it at 0600, named for its shape.
    test('a memory of an earlier release is copied, then brought through every release between to the last in one step', async () => {
        // Given - a memory release A made and closed
        const { dir, place } = held();
        await made(place, earlier);

        // When - the release C opens it
        const shelf = await opened(place, later, ledger());
        const rows = (await shelf.all(context)).map(
            (row) => `${row.store}/${row.key}=${decoder.decode(row.document)}`,
        );
        await shelf.close();
        const copies = readdirSync(dir).filter((name) => name.endsWith('.bak'));
        const copy = join(dir, copies[0] ?? 'none');

        // Then - it carries C's stamp and the rows B then C rewrote, and one copy holds A's stamp and rows, at 0600
        expect([shapeOf(join(dir, file)), rows]).toStrictEqual([
            later,
            ['probe.moved/k1=one+b+c', 'probe.moved/k2=two+b+c'],
        ]);
        expect(copies).toHaveLength(1);
        expect(copies[0]).toMatch(/^memory\.db\.shape-21\.\d{8}T\d{6}Z\.bak$/u);
        expect([lstatSync(copy).mode % 0o1000, shapeOf(copy), rowsIn(copy)]).toStrictEqual([
            0o600,
            earlier,
            releasedRows,
        ]);
        expect(names(dir).split(' ').toSorted()).toStrictEqual([file, copies[0]].toSorted());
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
        expect([shapeOf(join(dir, file)), rowsIn(join(dir, file))]).toStrictEqual([
            earlier,
            releasedRows,
        ]);
        expect(readdirSync(dir).filter((name) => name.endsWith('.bak'))).toHaveLength(1);
    });

    // invariant: a build that is not the ledger's head brings nothing forward, so a memory of an earlier release is refused
    // and left as it was, like one of a later release.
    test.each([
        ['an earlier release opened by a build of development', earlier, 99],
        ['an earlier release opened by a release that is not the last', earlier, 22],
        ['a later release opened by an earlier one', later, 22],
    ])('a memory no step brings forward is refused, every byte as it was: %s', async (_, memory, build) => {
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
    });

    test('a release killed with no warning inside the step that brings the memory forward leaves it at its release', async () => {
        // Given - a memory release A made, its bytes, and the release C killed inside its step
        const { dir, place } = held();
        await made(place, earlier);
        const bytes = readFileSync(join(dir, file));
        const reached = await ran(writer, dir, 'migrating');
        const untouched = readFileSync(join(dir, file)).equals(bytes);

        // When - the release A opens it again
        const again = await opened(place, earlier);
        const rows = (await again.all(context)).map(
            (row) => `${row.store}/${row.key}=${decoder.decode(row.document)}`,
        );
        await again.close();

        // Then - nothing of the step landed: A's bytes before the opening, A's rows and stamp after it, whole
        expect([reached, untouched]).toStrictEqual([true, true]);
        expect([shapeOf(join(dir, file)), rows]).toStrictEqual([earlier, releasedRows]);
        expect(
            outside(
                join(dir, file),
                (database) =>
                    database
                        .query<{ integrity_check: string }, []>('PRAGMA integrity_check')
                        .get()?.integrity_check,
            ),
        ).toBe('ok');
    }, 60_000);
});
