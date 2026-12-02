import { Database } from 'bun:sqlite';
import { join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../../kernel/failure/failure.ts';
import { damaged } from '../../../../../../kernel/record/record.ts';
import { stepFailed } from '../../../../contract/memory.ts';
import type { Place, Rows } from '../../../../contract/memory.ts';
import { file, open } from '../sqlite.ts';
import { held, shapeOf } from './__setup__/held.ts';

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: a memory holding one row of its own, `probe.one/a`, and one a build that is not this program wrote, whose key
// is the byte FF, no UTF-8; closed.
async function planted(dir: string, place: Place): Promise<void> {
    const shelf = await open(place, []);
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
    test('a row whose key is no UTF-8 refuses the act that reaches it, naming it in hexadecimal, and no other', async () => {
        // Given - a memory holding a row of its own and one whose key is no UTF-8
        const { dir, place } = held();
        await planted(dir, place);
        const shelf = await open(place, []);

        // When - the memory is listed and read, and another store is written
        const seen = [
            await answered(async () => await shelf.list(context, 'probe.one')),
            await answered(async () => await shelf.all(context)),
        ];
        const [own] = await shelf.get(context, 'probe.one', 'a');
        await shelf.put(context, 'probe.two', 'b', encoder.encode('b'));
        const other = await shelf.list(context, 'probe.two');
        await shelf.close();

        // Then - each act that reaches the row is refused naming it, and the others answer
        expect(seen).toStrictEqual([refused, refused]);
        expect([decoder.decode(own), other.map((row) => row.key)]).toStrictEqual(['a', ['b']]);
    });

    test('a step that lists such a row fails, and leaves no second row of it', async () => {
        // Given - a memory holding a row whose key is no UTF-8
        const { dir, place } = held();
        await planted(dir, place);

        // When - a chain whose step lists the store and writes each row again opens it
        const step = { change: duplicated, number: 1, says: 'writes every row again', shapes: {} };
        const chained = await answered(async () => await open(place, [step]));
        const rows = new Database(join(dir, file), { readonly: true });
        const counted = rows.query<{ rows: number }, []>('SELECT count(*) AS rows FROM row').get();
        rows.close(false);

        // Then - the chain fails, the memory keeps its two rows alone, and its shape is as it was
        expect([
            String(chained).startsWith(stepFailed.code),
            counted?.rows,
            shapeOf(join(dir, file)),
        ]).toStrictEqual([true, 2, 0]);
    });
});
