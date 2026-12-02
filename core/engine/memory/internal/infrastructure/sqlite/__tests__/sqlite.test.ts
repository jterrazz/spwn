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
import { foreign, newer, stepFailed } from '../../../../contract/memory.ts';
import type { Place, Rows, Step } from '../../../../contract/memory.ts';
import { before, file, open } from '../sqlite.ts';
import type { Shelf } from '../sqlite.ts';
import { held, placeOf, scratch, shapeOf } from './__setup__/held.ts';

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();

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
        expect([stat.isFile(), stat.mode & 0o777]).toStrictEqual([true, 0o600]);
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

        // Then - the memory is refused as foreign, and the other file is as it was
        expect(await code(async () => await opened(place))).toBe(foreign.code);
        expect(readFileSync(other, 'utf8')).toBe("the bytes of another program's file");
    });

    test('testTheMemoryIsOpenedOnlyInTheFolderTheEngineWorksIn', async () => {
        // Given - a folder held, and an engine whose path leads to another
        const { dir } = held();
        const elsewhere = scratch();

        // Then - the memory is refused as foreign, and neither folder was written
        expect(await code(async () => await opened(placeOf(dir, elsewhere)))).toBe(foreign.code);
        expect([readdirSync(dir), readdirSync(elsewhere)]).toStrictEqual([[], []]);
    });

    test('testAMemoryOfANewerShapeIsRefusedAndNeverWrittenOver', async () => {
        // Given - a memory a build of one step wrote, closed
        const { dir, place } = held();
        const shelf = await open(place, [step(1, 'renames', renamed)]);
        await shelf.put(context, 'probe.one', 'a', encoder.encode('a'));
        await shelf.close();
        const kept = readFileSync(join(dir, file));

        // Then - a build of no step refuses it as newer, and its file is as it was
        expect(await code(async () => await opened(place))).toBe(newer.code);
        expect(readFileSync(join(dir, file)).equals(kept)).toBe(true);
    });

    test('testTheChainRunsOnceOnACopyMadeBesideFirst', async () => {
        // Given - a memory of shape 0 holding two rows, opened again with a chain of one step
        const { dir, place } = held();
        const first = await open(place);
        for (const key of ['a', 'b']) {
            await first.put(context, 'probe.one', key, encoder.encode(key));
        }
        await first.close();
        const chain = [step(1, 'renames', renamed)];
        const shelf = await open(place, chain);
        const rows = await shelf.list(context, 'probe.one');
        await shelf.close();

        // When - it is opened once more with the same chain
        const again = await opened(place, chain);
        const [row] = await again.list(context, 'probe.one');

        // Then - the chain ran once, and the copy beside holds the memory as it was before it
        expect(shapeOf(join(dir, file))).toBe(1);
        expect(rows.map((one) => decoder.decode(one.document))).toStrictEqual([
            'renamed a',
            'renamed b',
        ]);
        const copy = new Database(join(dir, before(0)), { readonly: true });
        const kept = copy
            .query("SELECT group_concat(document, ',') AS kept FROM row WHERE store = 'probe.one'")
            .get() as { kept: Uint8Array | string };
        copy.close();
        expect(typeof kept.kept === 'string' ? kept.kept : decoder.decode(kept.kept)).toBe('a,b');
        expect(decoder.decode(row?.document)).toBe('renamed a');
    });

    test('testAStepThatFailsRollsBackEveryStepAndNamesItself', async () => {
        // Given - a memory of shape 0 holding one row, and a chain whose second step fails
        const { dir, place } = held();
        const first = await open(place);
        await first.put(context, 'probe.one', 'a', encoder.encode('a'));
        await first.close();
        const broken = new Error('a document it cannot read');
        const chain = [
            step(1, 'renames', renamed),
            step(2, 'reads what it cannot', () => {
                throw broken;
            }),
        ];

        // When - it is opened with that chain
        let refused: unknown;
        try {
            await opened(place, chain);
        } catch (error) {
            refused = error;
        }
        const named = failure(refused);

        // Then - the failure names its step and holds its cause, the copy stays, and the memory is as it was
        expect([named?.mode.code, named?.subject, named?.unwrap() === broken]).toStrictEqual([
            stepFailed.code,
            'step 2, reads what it cannot',
            true,
        ]);
        expect(lstatSync(join(dir, before(0))).isFile()).toBe(true);
        const shelf = await opened(place);
        const [document] = await shelf.get(context, 'probe.one', 'a');
        expect(shapeOf(join(dir, file))).toBe(0);
        expect(decoder.decode(document)).toBe('a');
    });

    // invariant: a reader of the memory while a write is in flight sees it as it was before that write, whole, and
    // waits for nothing; a reader opened read-only from outside writes nothing.
    test('testAReadWhileAWriteIsInFlightSeesTheMemoryBeforeIt', async () => {
        // Given - a row written, then amended by a change that reads the memory from outside before it answers
        const { dir, place } = held();
        const shelf = await opened(place);
        await shelf.put(context, 'probe.one', 'a', encoder.encode('before'));
        const seen: unknown[] = [];
        await shelf.amend(context, 'probe.one', 'a', () => {
            const outside = new Database(join(dir, file), { readonly: true });
            const row = outside.query("SELECT document FROM row WHERE key = 'a'").get() as {
                document: Uint8Array;
            };
            seen.push(decoder.decode(row.document));
            try {
                outside.run('DELETE FROM row');
                seen.push('a reader opened read-only wrote');
            } catch {
                seen.push('refused');
            }
            outside.close();
            return encoder.encode('after');
        });
        const [after] = await shelf.get(context, 'probe.one', 'a');

        // Then - the reader saw the row as it was and wrote nothing, and the write landed
        expect(seen).toStrictEqual(['before', 'refused']);
        expect(decoder.decode(after)).toBe('after');
    });

    test('testTheRowsOfAStepAreTheRowsOfTheMemory', async () => {
        // Given - a memory of three rows, opened with a step that deletes one and writes into another store
        const { place } = held();
        const first = await open(place);
        for (const key of ['0', '1', '2']) {
            await first.put(context, 'probe.one', key, encoder.encode('x'));
        }
        await first.close();
        const shelf = await opened(place, [
            step(1, 'keeps one', (rows) => {
                rows.delete('probe.one', '0');
                rows.put('probe.two', 'moved', encoder.encode('y'));
            }),
        ]);

        // Then - every row of the memory is what the step left
        const every = await shelf.all(context);
        expect(every.map((row) => `${row.store}/${row.key}`)).toStrictEqual([
            'probe.one/1',
            'probe.one/2',
            'probe.two/moved',
        ]);
    });
});
