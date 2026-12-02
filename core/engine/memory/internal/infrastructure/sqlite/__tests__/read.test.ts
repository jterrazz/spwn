import { readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../../kernel/failure/failure.ts';
import { closed, foreign, otherShape } from '../../../../contract/memory.ts';
import type { Place } from '../../../../contract/memory.ts';
import { read } from '../read.ts';
import { file, open } from '../sqlite.ts';
import { held, names, ours, placeOf, scratch, theirs } from './__setup__/held.ts';

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: the code of the failure an act threw, empty when it threw none.
async function code(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return failure(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

// value: a memory a build of a stamp opened and closed, holding nothing.
async function closedMemory(place: Place, stamp = ours): Promise<void> {
    const shelf = await open(place, stamp);
    await shelf.close();
}

describe('read', () => {
    test('testAReadOfAFolderWithNoMemoryFindsNothingAndMakesNothing', async () => {
        // Given - a folder held with nothing in it
        const { dir, place } = held();

        // When - the memory is read
        const [shelf, found] = await read(place, ours);

        // Then - nothing is found, and nothing is made
        expect([shelf, found, names(dir)]).toStrictEqual([undefined, false, '']);
    });

    test('testAReadSeesWhatTheEngineKeptAndWritesNothing', async () => {
        // Given - a memory the engine kept one row in, closed
        const { dir, place } = held();
        const kept = await open(place, ours);
        await kept.put(context, 'probe.one', 'a', encoder.encode('kept'));
        await kept.close();
        const bytes = readFileSync(join(dir, file));
        const listed = names(dir);

        // When - it is read, then written through what the read answered, then opened by the engine
        const [shelf, found] = await read(place, ours);
        const rows = (await shelf?.all(context)) ?? [];
        const writes = [
            await code(
                async () => await shelf?.put(context, 'probe.one', 'b', encoder.encode('b')),
            ),
            await code(async () => await shelf?.empty(context, 'probe.one')),
        ];
        await shelf?.close();
        const unchanged = [readFileSync(join(dir, file)).equals(bytes), names(dir) === listed];
        const again = await open(place, ours);
        const [written, present] = await again.get(context, 'probe.one', 'a');
        await again.close();

        // Then - the read saw the row, wrote nothing, left the folder as it was, and the engine reads it again
        expect([found, rows.map((row) => decoder.decode(row.document))]).toStrictEqual([
            true,
            ['kept'],
        ]);
        expect(writes.map((one) => one === '')).toStrictEqual([false, false]);
        expect(unchanged).toStrictEqual([true, true]);
        expect([decoder.decode(written), present]).toStrictEqual(['kept', true]);
    });

    test.each([
        [
            'a link at the memory',
            (dir: string, other: string) => {
                symlinkSync(other, join(dir, file));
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
    ])('testAReadRefusesWhatTheEngineRefuses: %s', async (_, planted) => {
        // Given - another program's file, and what stands at the memory's place
        const { dir, place } = held();
        const other = join(scratch(), 'another.db');
        writeFileSync(other, 'theirs', { mode: 0o600 });
        planted(dir, other);

        // When - the memory is read
        const refused = await code(async () => await read(place, ours));

        // Then - the read is refused as foreign
        expect(refused).toBe(foreign.code);
    });

    test.each([`${file}-wal`, `${file}-journal`])(
        'testAReadOfAMemoryWithWritesNotFoldedInIsRefusedAndMakesNothing: %s',
        async (left) => {
            // Given - a memory, and a log beside it holding writes an engine never folded in
            const { dir, place } = held();
            await closedMemory(place);
            writeFileSync(join(dir, left), 'unfolded', { mode: 0o600 });
            const listed = names(dir);

            // When - the memory is read
            const refused = await code(async () => await read(place, ours));

            // Then - the read is refused as closed, and the folder holds what it held
            expect([refused, names(dir)]).toStrictEqual([closed.code, listed]);
        },
    );

    test('testAReadOfANewerMemoryIsRefused', async () => {
        // Given - a memory a build of another shape wrote
        const { place } = held();
        await closedMemory(place, theirs);

        // When - this build reads it
        const refused = await code(async () => await read(place, ours));

        // Then - it is refused as of another shape
        expect(refused).toBe(otherShape.code);
    });

    test('testAReadOnlyInTheFolderItHolds', async () => {
        // Given - a memory, and a reader whose path leads to another folder
        const { dir, place } = held();
        await closedMemory(place);

        // When - the memory is read
        const refused = await code(async () => await read(placeOf(dir, scratch()), ours));

        // Then - the read is refused as foreign
        expect(refused).toBe(foreign.code);
    });
});
