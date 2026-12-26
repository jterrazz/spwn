import { Database } from 'bun:sqlite';
import { join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../../kernel/failure/failure.ts';
import { damaged } from '../../../../../../kernel/record/record.ts';
import type { Place } from '../../../../contract/memory.ts';
import type { Rows } from '../../../domain/releases.ts';
import { rowsOf, shapeOf, statements } from '../rows.ts';
import { file, open, Shelf } from '../sqlite.ts';
import { held, ours, outside } from './__setup__/held.ts';

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: a memory holding one row of its own, `probe.one/a`, and one a build that is not this program wrote, whose key
// is the byte FF, no UTF-8; closed.
async function planted(dir: string, place: Place): Promise<void> {
    const shelf = await open(place, ours);
    await shelf.put(context, 'probe.one', 'a', encoder.encode('a'));
    await shelf.close();
    const other = new Database(join(dir, file));
    other.run("INSERT INTO row VALUES ('probe.one', CAST(x'ff' AS TEXT), x'62')");
    other.close(false);
}

// value: what an act threw, as the code and the subject of its failure, or what it answered.
async function answered(act: () => Promise<unknown>): Promise<unknown> {
    try {
        return await act();
    } catch (error) {
        const declared = failure(error);
        return declared === undefined
            ? String(error)
            : `${declared.mode.code}: ${declared.subject}`;
    }
}

const refused = `${damaged.code}: 70726f62652e6f6e65/ff: a store or a key that is no UTF-8, written by no build of this program`;

function duplicated(rows: Rows): void {
    for (const row of rows.list('probe.one')) {
        rows.put(row.store, row.key, row.document);
    }
}

describe('rows', () => {
    test('a damaged key names the stored bytes even when SQLite ignores case', async () => {
        // Given - a store that matches a different spelling of its name
        const database = new Database(':memory:');
        database.run(statements.table.replace('store TEXT', 'store TEXT COLLATE NOCASE'));
        database.run("INSERT INTO row VALUES ('Probe.one', CAST(x'ff' AS TEXT), x'aa')");
        const shelf = new Shelf(database);
        const shape = shapeOf(database);

        // Then - both readings report the uppercase P of the stored name
        const listed = await answered(async () => await shelf.list(context, 'probe.one'));
        const keys = await answered(async () => await shelf.keys(context, 'probe.one'));
        await shelf.close();
        expect(shape.formed).toBe(true);
        expect(listed).toBe(refused.replace('7072', '5072'));
        expect(keys).toBe(listed);
    });

    test('keys keep byte order and a leading BOM without reading documents', async () => {
        // Given - a view that raises an integer overflow if SQLite reads the document column
        const shelf = await open(held().place, ours);
        for (const key of ['\u{10000}', '\uFEFFa', 'a', '']) {
            await shelf.put(context, 'probe.one', key, encoder.encode('damaged'));
        }
        shelf.database.run(
            'CREATE TEMP VIEW row AS SELECT store, key, abs(-9223372036854775808) AS document FROM main.row',
        );

        // Then - only the full listing fails
        const keys = await answered(async () => await shelf.keys(context, 'probe.one'));
        const empty = await answered(async () => await shelf.keys(context, 'probe.two'));
        const listed = await answered(async () => await shelf.list(context, 'probe.one'));
        await shelf.close();
        expect(keys).toStrictEqual(['', 'a', '\uFEFFa', '\u{10000}']);
        expect(empty).toStrictEqual([]);
        expect(String(listed)).toContain('integer overflow');
    });

    test('a row whose key is no UTF-8 refuses the act that reaches it, naming it in hexadecimal, and no other', async () => {
        // Given - a memory holding a row of its own and one whose key is no UTF-8
        const { dir, place } = held();
        await planted(dir, place);
        const shelf = await open(place, ours);

        // When - the memory is listed and read, and another store is written
        const seen = [
            await answered(async () => await shelf.keys(context, 'probe.one')),
            await answered(async () => await shelf.list(context, 'probe.one')),
            await answered(async () => await shelf.all(context)),
        ];
        const [own] = await shelf.get(context, 'probe.one', 'a');
        await shelf.put(context, 'probe.two', 'b', encoder.encode('b'));
        const other = await shelf.list(context, 'probe.two');
        await shelf.close();

        // Then - each act that reaches the row is refused naming it, and the others answer
        expect(seen).toStrictEqual([refused, refused, refused]);
        expect([decoder.decode(own), other.map((row) => row.key)]).toStrictEqual(['a', ['b']]);
    });

    test('a step that lists such a row fails, and leaves no second row of it', async () => {
        // Given - a memory holding a row whose key is no UTF-8
        const { dir, place } = held();
        await planted(dir, place);

        // When - a step lists the store and writes each row again
        const shelf = await open(place, ours);
        const stepped = await answered(async () => {
            shelf.step(() => {
                duplicated(rowsOf(shelf.database));
            });
            await Promise.resolve();
        });
        await shelf.close();
        const counted = outside(join(dir, file), (rows) =>
            rows.query<{ rows: number }, []>('SELECT count(*) AS rows FROM row').get(),
        );

        // Then - the step fails naming the row, and the memory keeps its two rows alone
        expect([stepped, counted?.rows]).toStrictEqual([refused, 2]);
    });
});
