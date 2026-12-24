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
import { check, compose, disk, print, released, releases, shapes, stamp } from '../composition.ts';
import { behind, otherShape, unshaped } from '../contract/memory.ts';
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
const golden = 1_101_045_583;

const stores = [
    declare('journal.lines', kept, probe),
    declare('probe.seen', refillable, probe),
    declare('probe.mirror', refillable, probe),
];

// value: the shape of this proof's memory: its one kept store with the print of its description, in place of the
// value: table of the program, whose stores are the bricks' and are no part of this proof.
const table = new Map([['journal.lines', print(probe)]]);

const memory = compose({ driver: disk, shapes: table, stores });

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

    test('this build is the last release: the ledger is headed by its stamp, and a moved shape is not released', () => {
        // Given - the shape of the memory, and the same shape with one store moved
        const movedStore = new Map([...shapes, ['vault.book', print(moved)]]);

        // When - each is checked against the ledger of the releases
        const said = [released(stamp(), releases), released(stamp(movedStore), releases)];

        // Then - the shape is the head, the ledger's one release, and the moved one is told to append a release
        expect(releases.at(-1)?.stamp).toBe(golden);
        expect(said[0]).toBe('');
        expect(said[1]).toContain(`stamped ${String(stamp(movedStore))}`);
    });

    test('a memory of an earlier release is brought forward by the engine, and refused as behind by the read with no engine', async () => {
        // Given - a memory an earlier release made, and the ledger whose head is this proof's shape
        const { dir, place } = held();
        const earlier = await open(place, 5);
        await earlier.put(context, 'journal.lines', 'a', encoder.encode('old'));
        await earlier.close();
        const forward = compose({
            driver: disk,
            releases: [
                { release: 'earlier', stamp: 5 },
                {
                    release: 'this',
                    stamp: stamp(table),
                    step: (rows) => {
                        rows.put('journal.lines', 'a', encoder.encode('new'));
                    },
                },
            ],
            shapes: table,
            stores,
        });

        // When - the command line reads it, then the engine opens it, then the command line reads it again
        const before = await refusal(async () => await forward.recall(place));
        const shut = await forward.open(place);
        await shut();
        const [calls, closed] = await forward.recall(place);
        const recalled = await handler(calls, 'memory.dump').invoke(context, '{}');
        await closed();

        // Then - the read was refused as behind, and the engine brought it to this build's stamp through the step
        expect(before).toBe(behind.code);
        expect(shapeOf(join(dir, 'memory.db'))).toBe(stamp(table));
        expect(marshal(recalled)).toBe(
            '{"rows":[{"store":"journal.lines","key":"a","document":"new"}]}',
        );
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

    test('a memory is composed for the stores it is handed alone: a kept store whose description moved with its table unchanged refuses the composition', () => {
        // Given - the stores of the shape, then a kept store of the same name whose description moved, then one the table does not name
        const sound = [declare('journal.lines', kept, probe)];
        const moving = [declare('journal.lines', kept, moved)];
        const unnamed = [declare('probe.kept', kept, probe)];

        // When - each is composed over the table
        const composed = [sound, moving, unnamed].map((handed) => {
            try {
                compose({ driver: disk, shapes: table, stores: handed });
            } catch (error) {
                return failure(error)?.mode.code ?? `not a failure: ${String(error)}`;
            }
            return '';
        });

        // Then - the first is composed, and the two others are refused as of no shape of the memory
        expect(composed).toStrictEqual(['', unshaped.code, unshaped.code]);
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
        expect(shapeOf(join(dir, 'memory.db'))).toBe(stamp(table));
        expect(marshal(reset)).toBe('{"emptied":["probe.mirror","probe.seen"]}');
        expect(marshal(recalled)).toBe(
            '{"rows":[{"store":"journal.lines","key":"a","document":"kept"}]}',
        );
    });

    test('a reset takes the fresh input the oracle refuses, asks its word for it, and refuses any other field as unread', async () => {
        // Given - a memory the engine opened in a fresh folder
        const { place } = held();
        const shut = await memory.open(place);
        const reset = handler(memory.calls, 'memory.reset');
        const said = async (input: string): Promise<string> =>
            await reset
                .invoke(context, input)
                .then(() => 'answered')
                .catch((error: unknown) => {
                    const refused = failure(error);
                    return refused === undefined
                        ? 'no code'
                        : [refused.mode.code, refused.said()]
                              .filter((one) => one !== '')
                              .join(': ');
                });

        // When - it is asked to start fresh with no word, with a value that is no switch, and with a field it does not read
        const told = [
            await said('{"fresh":"true"}'),
            await said('{"fresh":"spwn"}'),
            await said('{"fresh":"true","undeclared":true}'),
            await said('{"undeclared":true}'),
        ];
        await shut();

        // Then - the fresh form waits for its word, and a value that is no switch or a field no input names is bad input, said
        expect(told).toStrictEqual([
            'confirmation.word-needed',
            'call.bad-input: json: fresh is a switch, true or false',
            'call.bad-input: json: unknown field "undeclared"',
            'call.bad-input: json: unknown field "undeclared"',
        ]);
    });

    test('a memory of another shape is refused by the opening and by the read with no engine, every byte as it was', async () => {
        // Given - a memory a build of another stamp made and wrote
        const { dir, place } = held();
        const mine = stamp(table);
        const other = await open(place, mine % 2 === 0 ? mine + 1 : mine - 1);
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
