import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { marshal } from '../../../kernel/call/json.ts';
import type { Handler } from '../../../kernel/call/meta.ts';
import { named } from '../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../kernel/failure/failure.ts';
import { declare, kept, refillable } from '../../../kernel/record/record.ts';
import {
    Document,
    label,
    object,
    optional,
    required,
    string,
} from '../../../kernel/schema/schema.ts';
import { check, compose, disk, print, shapes, stamp } from '../composition.ts';
import { otherShape, unshaped } from '../contract/memory.ts';
import { held, shapeOf } from '../internal/infrastructure/sqlite/__tests__/__setup__/held.ts';
import { open } from '../internal/infrastructure/sqlite/sqlite.ts';

const context = background();
const encoder = new TextEncoder();

const says = required(string(), 'what it says', label);
const since = optional(string(), 'since when', label);

const probe = new Document({
    address: 'docs/reference/probe.md',
    kind: 'probe',
    root: object('a probe', 'one thing it says', { says, since }),
});

const moved = new Document({
    address: 'docs/reference/probe.md',
    kind: 'probe',
    root: object('a probe', 'one thing it says', { says, from: since }),
});

// value: the stamp of the shape of the memory this build reads, as the golden of its shape: a change of a store moves
// it, and the lot that moves it says that this build starts the owner's memory fresh.
const golden = 2_007_505_011;

const stores = [
    declare('journal.lines', kept, probe),
    declare('probe.seen', refillable, probe),
    declare('probe.mirror', refillable, probe),
];

const memory = compose({ driver: disk, stores });

// value: the code of the failure an act threw, empty when it threw none.
async function refusal(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return failure(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

function handler(calls: readonly Handler[], name: string): Handler {
    const found = calls.find((one) => one.meta().name === name);
    if (found === undefined) {
        throw new Error(`no call ${name}`);
    }
    return found;
}

describe('composition', () => {
    test('the stamp of the memory is the golden of its shape, and moves with any store of it', () => {
        // Given - the shape of the memory, and the same shape with one store moved, one more, and one less
        const movedStore = new Map([...shapes, ['vault.book', print(moved)]]);
        const oneMore = new Map([...shapes, ['probe.kept', print(probe)]]);
        const oneLess = new Map([...shapes].filter(([store]) => store !== 'vault.book'));

        // When - each is stamped
        const stamps = [stamp(), stamp(movedStore), stamp(oneMore), stamp(oneLess)];

        // Then - the shape stamps the golden, and each change stamps another, none of them the 0 of no stamp
        expect(stamps[0]).toBe(golden);
        expect(new Set(stamps).size).toBe(4);
        expect(stamps.every((one) => one > 0 && one < 2 ** 31)).toBe(true);
    });

    test('the program is refused at its composition for a kept store the shape does not name, or whose shape moved', () => {
        // Given - a store filled again, a kept store the shape does not name, and a kept one whose description moved
        const filled = declare('probe.seen', refillable, probe);
        const unnamed = declare('probe.kept', kept, probe);
        const movedKept = declare('journal.lines', kept, moved);

        // When - the shape checks each
        const checked = [filled, unnamed, movedKept].map((store) => {
            try {
                check([store]);
            } catch (error) {
                return failure(error)?.mode.code ?? `not a failure: ${String(error)}`;
            }
            return '';
        });

        // Then - the first owes nothing, and the two others are refused
        expect(checked).toStrictEqual(['', unshaped.code, unshaped.code]);
    });

    test('a memory the engine opens takes the stamp of this build, dumps what it keeps, and resets what is filled again', async () => {
        // Given - a memory the engine opened in a fresh folder, holding a kept row and a row filled again
        const { dir, place } = held();
        const shut = await memory.open(place);
        await memory.shelf.put(context, 'journal.lines', 'a', encoder.encode('kept'));
        await memory.shelf.put(context, 'probe.seen', 'b', encoder.encode('seen'));

        // When - it is reset, dumped, closed, and read with no engine
        const reset = await handler(memory.calls, 'memory.reset').invoke(
            named(context, 'reset'),
            '{}',
        );
        await shut();
        const [calls, closed] = await memory.recall(place);
        const recalled = await handler(calls, 'memory.dump').invoke(context, '{}');
        await closed();

        // Then - it carries the stamp, the reset emptied the stores filled again alone, and the read sees the kept row
        expect(shapeOf(join(dir, 'memory.db'))).toBe(stamp());
        expect(marshal(reset)).toBe('{"emptied":["probe.mirror","probe.seen"]}');
        expect(marshal(recalled)).toBe(
            '{"rows":[{"store":"journal.lines","key":"a","document":"kept"}]}',
        );
    });

    test('a memory of another shape is refused by the opening and by the read with no engine, every byte as it was', async () => {
        // Given - a memory a build of another stamp made and wrote
        const { dir, place } = held();
        const other = await open(place, stamp() % 2 === 0 ? stamp() + 1 : stamp() - 1);
        await other.put(context, 'journal.lines', 'a', encoder.encode('theirs'));
        await other.close();
        const bytes = readFileSync(join(dir, 'memory.db'));

        // When - this build's engine opens it, and its command line reads it
        const refused = [
            await refusal(async () => await memory.open(place)),
            await refusal(async () => await memory.recall(place)),
        ];

        // Then - both are refused as of another shape, and the file is as it was
        expect(refused).toStrictEqual([otherShape.code, otherShape.code]);
        expect(readFileSync(join(dir, 'memory.db')).equals(bytes)).toBe(true);
    });
});
