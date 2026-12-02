import { Database } from 'bun:sqlite';
import { chmodSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../../kernel/failure/failure.ts';
import { unopened } from '../../../../contract/memory.ts';
import type { Place, Rows, Step } from '../../../../contract/memory.ts';
import { disk } from '../driver.ts';
import type { Driver } from '../driver.ts';
import { statements } from '../rows.ts';
import { before, file, open } from '../sqlite.ts';
import { held, outside, shapeOf } from './__setup__/held.ts';
import { hundred, ran } from './__setup__/killed.ts';

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const writer = join(import.meta.dir, '__fixtures__/writer.ts');

function renamed(rows: Rows): void {
    for (const row of rows.list('probe.kept')) {
        rows.put(row.store, row.key, encoder.encode(`renamed ${decoder.decode(row.document)}`));
    }
}

const chain: readonly Step[] = [{ change: renamed, number: 1, says: 'renames', shapes: {} }];

// value: three rows, the fewest that tell a copy of one row from a copy of every row: each row put is a write that
// reaches the disk, so a hundred of them took seconds on a loaded disk.
const few = 3;

function keyed(i: number): string {
    return `k${String(i).padStart(3, '0')}`;
}

// value: a memory of shape 0 holding the few rows, closed.
async function planted(place: Place): Promise<void> {
    const shelf = await open(place, []);
    for (let i = 0; i < few; i += 1) {
        await shelf.put(context, 'probe.kept', keyed(i), encoder.encode(String(i)));
    }
    await shelf.close();
}

// value: what a copy holds, read from outside: its shape, and how many rows it keeps.
function holding(path: string): readonly [number, number] {
    return [
        shapeOf(path),
        outside(
            path,
            (database) =>
                database.query<{ rows: number }, []>('SELECT count(*) AS rows FROM row').get()
                    ?.rows ?? -1,
        ),
    ];
}

// value: what the memory and its folder are once the engine opens it with the chain: the copy's shape and rows, the
// memory's shape and its first row, and every name of the folder.
async function opened(dir: string, place: Place): Promise<unknown> {
    const shelf = await open(place, chain);
    const [first] = await shelf.list(context, 'probe.kept');
    await shelf.close();
    return {
        copy: holding(join(dir, before(0))),
        first: decoder.decode(first?.document),
        names: readdirSync(dir).toSorted(),
        shape: shapeOf(join(dir, file)),
    };
}

function whole(rows: number): Record<string, unknown> {
    return {
        copy: [0, rows],
        first: 'renamed 0',
        names: [file, before(0)],
        shape: 1,
    };
}

// value: a driver whose copy fails half-way, as a full disk fails it: a step of the copy begun and never ended.
const full: Driver = {
    ...disk,
    copy: (_database, place, name) => {
        const half = new Database(`${place.path}/${name}`);
        half.run('BEGIN IMMEDIATE');
        half.run(statements.table);
        half.close(false);
        throw new Error('database or disk is full');
    },
};

describe('copy', () => {
    test.each(['copying', 'copied'])(
        'a writer killed while it makes the copy leaves none at its name, and the next opening makes it whole: %s',
        async (moment) => {
            // Given - a writer killed inside the copy, or after it and before its move
            const { dir, place } = held();
            const reached = await ran(writer, dir, moment);
            const left = readdirSync(dir).includes(before(0));

            // When - the engine opens the memory again with the chain
            const after = await opened(dir, place);

            // Then - no copy stood at its name, and the copy is made whole before the chain ran
            expect([reached, left]).toStrictEqual([true, false]);
            expect(after).toStrictEqual({
                ...whole(hundred.length),
                first: 'renamed kind: probe\nn: 0\n',
            });
        },
        60_000,
    );

    test('a copy that fails half-way runs no step, and the next opening makes it whole', async () => {
        // Given - a memory of shape 0, and a copy that fails as a full disk fails it
        const { dir, place } = held();
        await planted(place);

        // When - the engine opens it with the chain, then again with a copy that holds
        let refused: unknown;
        try {
            await open(place, chain, full);
        } catch (error) {
            refused = error;
        }
        const between = [shapeOf(join(dir, file)), readdirSync(dir).includes(before(0))];
        const after = await opened(dir, place);

        // Then - the first opening is refused before any step, and the second makes the copy whole
        expect([failure(refused)?.mode.code, ...between]).toStrictEqual([unopened.code, 0, false]);
        expect(after).toStrictEqual(whole(few));
    });

    test.each([
        ['a copy of one row of the few', 1, false],
        ['a copy of every row beside a write never finished', few, true],
    ])('%s at its name is made again whole before the chain runs', async (_, rows, journal) => {
        // Given - a memory of shape 0 holding the few rows, and at the copy's name a copy of some of them
        const { dir, place } = held();
        await planted(place);
        const path = join(dir, before(0));
        const half = new Database(path);
        half.run(statements.table);
        half.transaction(() => {
            for (let i = 0; i < rows; i += 1) {
                half.run(statements.upsert, ['probe.kept', keyed(i), encoder.encode(String(i))]);
            }
        })();
        half.close(false);
        chmodSync(path, 0o600);
        if (journal) {
            writeFileSync(`${path}-journal`, 'a write never finished', { mode: 0o600 });
        }

        // When - the engine opens it with the chain
        const after = await opened(dir, place);

        // Then - the copy holds every row, and nothing of the unfinished write stays beside it
        expect(after).toStrictEqual(whole(few));
    });

    test('a whole copy at its name is kept as it is', async () => {
        // Given - a memory whose chain failed after its copy was made whole
        const { dir, place } = held();
        await planted(place);
        const failing: readonly Step[] = [
            {
                change: () => {
                    throw new Error('refused');
                },
                number: 1,
                says: 'fails',
                shapes: {},
            },
        ];
        await open(place, failing).catch(() => undefined);
        const kept = statSync(join(dir, before(0))).mtimeMs;

        // When - the engine opens it again with the chain
        const after = await opened(dir, place);
        const now = statSync(join(dir, before(0))).mtimeMs;

        // Then - the copy was kept, not made again
        expect([after, now]).toStrictEqual([whole(few), kept]);
    });
});
