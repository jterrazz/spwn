import { Database } from 'bun:sqlite';
import {
    linkSync,
    lstatSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../../kernel/failure/failure.ts';
import { cases } from '../../../../../../kernel/record/__tests__/__setup__/gatewaytest.ts';
import { closed, foreign, newer, stepFailed } from '../../../../contract/memory.ts';
import type { Place, Rows, Step } from '../../../../contract/memory.ts';
import { read } from '../read.ts';
import { before, file, open } from '../sqlite.ts';
import type { Shelf } from '../sqlite.ts';
import { held, names, outside, placeOf, scratch, shapeOf } from './__setup__/held.ts';
import { after, hundred, ran } from './__setup__/killed.ts';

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

async function opened(place: Place, chain: readonly Step[] = []): Promise<Shelf> {
    const shelf = await open(place, chain);
    shelves.push(shelf);
    return shelf;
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

function step(number: number, says: string, change: (rows: Rows) => void): Step {
    return { change, number, says, shapes: {} };
}

function renamed(rows: Rows): void {
    for (const row of rows.list('probe.one')) {
        rows.put('probe.one', row.key, encoder.encode(`renamed ${decoder.decode(row.document)}`));
    }
}

// value: the text a row holds in one store of a memory, read from outside.
function texts(path: string, store: string): string {
    return outside(path, (database) =>
        database
            .query<{ bytes: Uint8Array }, [string]>(
                'SELECT document AS bytes FROM row WHERE store = ?',
            )
            .all(store)
            .map((row) => decoder.decode(row.bytes))
            .join(','),
    );
}

async function said(shelf: Shelf, store: string, key: string): Promise<string> {
    const [written] = await shelf.get(context, store, key);
    return decoder.decode(written);
}

async function rowsOfMemory(place: Place, rows: readonly string[]): Promise<void> {
    const first = await open(place, []);
    for (const key of rows) {
        await first.put(context, 'probe.one', key, encoder.encode(key));
    }
    await first.close();
}

// value: what a read with no engine answers on a folder, and whether it left the folder holding what it held.
async function readWithNoEngine(dir: string, place: Place): Promise<readonly [string, boolean]> {
    const listed = names(dir);
    const refused = await code(async () => await read(place, []));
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

    test('testAMemoryOfANewerShapeIsRefusedAndNeverWrittenOver', async () => {
        // Given - a memory a build of one step wrote, closed
        const { dir, place } = held();
        const shelf = await open(place, [step(1, 'renames', renamed)]);
        await shelf.put(context, 'probe.one', 'a', encoder.encode('a'));
        await shelf.close();
        const kept = readFileSync(join(dir, file));

        // When - a build of no step opens it
        const refused = await code(async () => await opened(place));

        // Then - it is refused as newer, and its file is as it was
        expect(refused).toBe(newer.code);
        expect(readFileSync(join(dir, file)).equals(kept)).toBe(true);
    });

    test('testTheChainRunsOnceOnACopyMadeBesideFirst', async () => {
        // Given - a memory of shape 0 holding two rows, opened again with a chain of one step, then once more
        const { dir, place } = held();
        await rowsOfMemory(place, ['a', 'b']);
        const chain = [step(1, 'renames', renamed)];
        const shelf = await open(place, chain);
        const rows = await shelf.list(context, 'probe.one');
        await shelf.close();
        const again = await opened(place, chain);

        // When - the memory, its copy and the rows opened again are read
        const shape = shapeOf(join(dir, file));
        const copy = texts(join(dir, before(0)), 'probe.one');
        const twice = await said(again, 'probe.one', 'a');

        // Then - the chain ran once, and the copy beside holds the memory as it was before it
        expect(shape).toBe(1);
        expect(rows.map((one) => decoder.decode(one.document))).toStrictEqual([
            'renamed a',
            'renamed b',
        ]);
        expect([copy, twice]).toStrictEqual(['a,b', 'renamed a']);
    });

    test('testAStepThatFailsRollsBackEveryStepAndNamesItself', async () => {
        // Given - a memory of shape 0 holding one row, and a chain whose second step fails
        const { dir, place } = held();
        await rowsOfMemory(place, ['a']);
        const broken = new Error('a document it cannot read');
        const chain = [
            step(1, 'renames', renamed),
            step(2, 'reads what it cannot', () => {
                throw broken;
            }),
        ];

        // When - it is opened with that chain, then with none
        let refused: unknown;
        try {
            await opened(place, chain);
        } catch (error) {
            refused = error;
        }
        const named = failure(refused);
        const copied = lstatSync(join(dir, before(0))).isFile();
        const shelf = await opened(place);

        // Then - the failure names its step and holds its cause, the copy stays, and the memory is as it was
        expect([named?.mode.code, named?.subject, named?.unwrap() === broken]).toStrictEqual([
            stepFailed.code,
            'step 2, reads what it cannot',
            true,
        ]);
        expect([
            copied,
            shapeOf(join(dir, file)),
            await said(shelf, 'probe.one', 'a'),
        ]).toStrictEqual([true, 0, 'a']);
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

    test('testTheRowsOfAStepAreTheRowsOfTheMemory', async () => {
        // Given - a memory of three rows, opened with a step that deletes one and writes into another store
        const { place } = held();
        await rowsOfMemory(place, ['0', '1', '2']);
        const shelf = await opened(place, [
            step(1, 'keeps one', (rows) => {
                rows.delete('probe.one', '0');
                rows.put('probe.two', 'moved', encoder.encode('y'));
            }),
        ]);

        // When - every row is read
        const every = await shelf.all(context);

        // Then - every row of the memory is what the step left
        expect(every.map((row) => `${row.store}/${row.key}`)).toStrictEqual([
            'probe.one/1',
            'probe.one/2',
            'probe.two/moved',
        ]);
    });

    test('testTheWriterThatIsKilled', async () => {
        // Given - the writer the crash proof kills, on a folder of its own
        const { dir, place } = held();

        // When - it is left to run through
        const reached = await ran(writer, dir, 'through');
        const left = await after(dir, place);

        // Then - it wrote every row the proof counts, at shape 0
        expect(reached).toBe(true);
        expect(left).toStrictEqual({ integrity: 'ok', kept: hundred, partial: 0, shape: 0 });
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
            expect(left).toStrictEqual({ integrity: 'ok', kept: hundred, partial: 0, shape: 0 });
        },
        60_000,
    );
});
