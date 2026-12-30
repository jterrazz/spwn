import { Database } from 'bun:sqlite';
import { chmodSync, linkSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { disk } from '../driver.ts';
import { copyOf, fillingOf } from '../forward.ts';
import { open } from '../sqlite.ts';
import { swept } from '../swept.ts';
import { held, names, ours, placeOf } from './support/held.ts';
import { ran } from './support/killed.ts';
import { earlier, later, ledger, made } from './support/released.ts';

const writer = join(import.meta.dir, '__fixtures__/writer.ts');
const keptAt = new Date(Date.UTC(2026, 11, 6, 10, 15, 0));

// value: a database made at a path at 0600 by the statements given.
function database(path: string, ...statements: readonly string[]): void {
    const file = new Database(path, { create: true });
    for (const statement of statements) {
        file.run(statement);
    }
    file.close(false);
    chmodSync(path, 0o600);
}

const rows =
    'CREATE TABLE row (store TEXT NOT NULL, key TEXT NOT NULL, document BLOB NOT NULL, PRIMARY KEY (store, key)) WITHOUT ROWID';

const stamped = `PRAGMA user_version = ${earlier}`;

const cuts = (dir: string): readonly string[] =>
    names(dir)
        .split(' ')
        .filter((name) => name.includes('.filling'));

describe('swept', () => {
    // invariant: a copy cut short is as long as the memory: the next opening takes it away, and keeps its own.
    test('a copy whose process was killed goes at the next opening, and one whole copy stands', async () => {
        // Given - a long memory release A made, and a release C killed as it fills the copy
        const { dir, place } = held();
        await made(place, earlier);
        const shelf = await open(place, earlier);
        for (let i = 0; i < 8; i += 1) {
            await shelf.put(background(), 'probe.kept', `long${i}`, new Uint8Array(1024 * 1024));
        }
        await shelf.close();
        const reached = await ran(writer, dir, 'filling');
        const [cut = 'none'] = cuts(dir);
        const long = statSync(join(dir, cut)).size > 1024 * 1024;

        // When - the release C opens it again
        const next = await open(place, later, disk, ledger());
        await next.close();

        // Then - what was cut is gone, its journal with it, and the one copy is whole
        expect([reached, long, cuts(dir)]).toStrictEqual([true, true, []]);
        expect(names(dir)).toMatch(/^memory\.db memory\.db\.shape-21\.\d{8}T\d{6}Z\.bak$/u);
    });

    test('a copy another process still fills is left, and the opening goes on', async () => {
        // Given - a memory, and a copy a live connection holds the lock of
        const { dir, place } = held();
        await made(place, ours);
        const name = fillingOf(earlier, keptAt);
        database(join(dir, name));
        const filler = new Database(join(dir, name));
        filler.run('BEGIN IMMEDIATE');
        filler.run(rows);

        // When - the memory is opened, then again once that one let go
        const shelf = await open(place, ours);
        await shelf.close();
        const during = cuts(dir);
        filler.run('ROLLBACK');
        filler.close(false);
        const next = await open(place, ours);
        await next.close();

        // Then - it stayed while it was filled, and went after
        expect([during.includes(name), cuts(dir)]).toStrictEqual([true, []]);
    });

    test('a copy filled whole and not yet named goes, and whole copies stay', async () => {
        // Given - a memory, a copy cut right before its name, and a whole one
        const { dir, place } = held();
        await made(place, ours);
        database(join(dir, fillingOf(earlier, keptAt)), rows, stamped);
        database(join(dir, copyOf(earlier, keptAt)), rows, stamped);

        // When - the folder is swept
        await swept(disk, place);

        // Then - the whole one alone is there beside the memory
        expect(names(dir)).toBe(`memory.db ${copyOf(earlier, keptAt)}`);
    });

    // invariant: at any doubt a file is left as it is, to the byte.
    test.each([
        ['a table of another', fillingOf(earlier, keptAt), ['CREATE TABLE theirs (word TEXT)']],
        ['a table beside the rows', fillingOf(earlier, keptAt), [rows, 'CREATE TABLE b (c)']],
        ['another stamp', fillingOf(earlier, keptAt), [rows, 'PRAGMA user_version = 9']],
        ['another name', 'memory.db.shape-21.mine.filling', [rows, stamped]],
    ] as const)('a file that holds %s stays as it was', async (_what, name, statements) => {
        // Given - a memory, and that file beside it
        const { dir, place } = held();
        await made(place, ours);
        const path = join(dir, name);
        database(path, ...statements);
        const bytes = readFileSync(path);

        // When - the memory is opened
        const shelf = await open(place, ours);
        await shelf.close();

        // Then - it is there, to the byte
        expect(readFileSync(path).equals(bytes)).toBe(true);
    });

    test('a file that is no database, one others may read and one with a second name stay', async () => {
        // Given - a memory, and those three under names of a cut copy
        const { dir, place } = held();
        await made(place, ours);
        const [text, open644, twice] = [0, 1, 2].map((after) =>
            fillingOf(earlier, new Date(keptAt.getTime() + after * 1000)),
        );
        writeFileSync(join(dir, `${text}`), 'mine', { mode: 0o600 });
        database(join(dir, `${open644}`), rows, stamped);
        chmodSync(join(dir, `${open644}`), 0o644);
        database(join(dir, `${twice}`), rows, stamped);
        linkSync(join(dir, `${twice}`), join(dir, 'second'));

        // When - the memory is opened
        const shelf = await open(place, ours);
        await shelf.close();

        // Then - they are there
        expect(cuts(dir)).toStrictEqual([`${text}`, `${open644}`, `${twice}`]);
    });

    test('a copy of another user stays', async () => {
        // Given - a memory, and a cut copy the system says is another user's
        const { dir, place } = held();
        await made(place, ours);
        const name = fillingOf(earlier, keptAt);
        database(join(dir, name), rows, stamped);
        const shared = {
            ...place,
            at: async (one: string) => {
                const found = await place.at(one);
                return found !== undefined && one === name
                    ? { ...found, uid: place.uid + 1 }
                    : found;
            },
        };

        // When - the folder is swept
        await swept(disk, shared);

        // Then - it is there
        expect(cuts(dir)).toStrictEqual([name]);
    });

    test('memory reopens with its stored documents even if listing the folder fails', async () => {
        // Given - a memory in a place that refuses to say its names
        const { dir, place } = held();
        await made(place, ours);
        const mute = {
            ...placeOf(dir),
            names: async () => await Promise.reject(new Error('EIO')),
        };

        // When - it is opened
        const shelf = await open(mute, ours);
        const kept = await shelf.list(background(), 'probe.kept');
        await shelf.close();

        // Then - both original keys and their documents are readable after reopening
        const decoder = new TextDecoder();
        expect(kept.map((row) => [row.key, decoder.decode(row.document)])).toStrictEqual([
            ['k1', 'one'],
            ['k2', 'two'],
        ]);
    });
});
