import { constants, Database } from 'bun:sqlite';
import { join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../../kernel/failure/failure.ts';
import { closed } from '../../../../contract/memory.ts';
import { read } from '../read.ts';
import { file, open } from '../sqlite.ts';
import { held, names, shapeOf } from './__setup__/held.ts';

const context = background();
const decoder = new TextDecoder();
const writer = join(import.meta.dir, '__setup__', 'writer.ts');

// value: whether the writer said the moment it waits at before its output ended; it is then killed with no warning,
// or, at `through`, left to end.
async function ran(dir: string, moment: string): Promise<boolean> {
    const child = Bun.spawn([process.execPath, writer, dir, moment], {
        stderr: 'ignore',
        stdout: 'pipe',
    });
    const reader = child.stdout.getReader();
    let said = '';
    let reached = false;
    while (!reached) {
        const { done, value } = await reader.read();
        if (done) {
            break;
        }
        said += decoder.decode(value);
        reached = said.split('\n').some((line) => line.trim() === moment);
    }
    if (moment !== 'through') {
        child.kill('SIGKILL');
    }
    await child.exited;
    return reached;
}

// value: what the memory holds once the engine opens it again: whether it is whole, its kept rows, the rows of the
// step, and its shape.
async function after(dir: string, place: Parameters<typeof open>[0]): Promise<unknown> {
    const shelf = await open(place, []);
    const kept = await shelf.list(context, 'probe.kept');
    const partial = await shelf.list(context, 'probe.partial');
    await shelf.close();
    const database = new Database(
        `file:${encodeURI(join(dir, file))}?mode=ro&immutable=1`,
        constants.SQLITE_OPEN_READONLY | constants.SQLITE_OPEN_URI,
    );
    const integrity = database.query('PRAGMA integrity_check').get() as {
        integrity_check: string;
    };
    database.close();
    return {
        integrity: integrity.integrity_check,
        kept: kept.map((row) => `${row.key}=${decoder.decode(row.document)}`),
        partial: partial.length,
        shape: shapeOf(join(dir, file)),
    };
}

const hundred = Array.from(
    { length: 100 },
    (_, i) => `k${String(i).padStart(3, '0')}=kind: probe\nn: ${String(i)}\n`,
);

describe('crash', () => {
    test('testTheWriterThatIsKilled', async () => {
        // Given - the writer the crash proof kills, left to end on a folder of its own
        const { dir, place } = held();

        // When - it runs through
        const reached = await ran(dir, 'through');

        // Then - it wrote every row the proof counts, at shape 0
        expect(reached).toBe(true);
        expect(await after(dir, place)).toStrictEqual({
            integrity: 'ok',
            kept: hundred,
            partial: 0,
            shape: 0,
        });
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
            const reached = await ran(dir, moment);
            expect(reached).toBe(true);

            // When - between two writes, the memory is read with no engine
            if (moment === 'between') {
                const listed = names(dir);
                let refused: unknown;
                try {
                    await read(place, []);
                } catch (error) {
                    refused = error;
                }
                expect([failure(refused)?.mode.code, names(dir)]).toStrictEqual([
                    closed.code,
                    listed,
                ]);
            }

            // Then - the engine opens it whole, every finished write kept and none of the step
            expect(await after(dir, place)).toStrictEqual({
                integrity: 'ok',
                kept: hundred,
                partial: 0,
                shape: 0,
            });
        },
        60_000,
    );
});
