import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { marshal } from '../../../../../kernel/call/json.ts';
import type { Handler } from '../../../../../kernel/call/meta.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../kernel/failure/failure.ts';
import { compose, disk, releases, stamp } from '../../../composition.ts';
import { otherShape } from '../../../contract/memory.ts';
import {
    held,
    names,
    rowsIn,
    shapeOf,
} from '../../../internal/infrastructure/sqlite/__tests__/__setup__/held.ts';
import { open } from '../../../internal/infrastructure/sqlite/sqlite.ts';

const context = background();
const encoder = new TextEncoder();

// value: the memory as a program of this build composes it: the shape, the stamp and the ledger of the program, with
// no store of a proof's own.
const memory = compose({ driver: disk, stores: [] });

// value: rows as bricks of the program keep them, `<store>/<key>` to its document, in stores kept and filled again.
const rows: readonly (readonly [store: string, key: string, document: string])[] = [
    ['machine.machines', 'dev', '{"kind":"machine-record","id":"dev","name":"dev"}'],
    ['plugins.installs', 'zed on dev@1', '{"kind":"install","plugin":"zed","way":"cask"}'],
    ['sources.followed', 'fleet', '{"kind":"source","name":"fleet"}'],
    ['vault.book', 'book', '{"kind":"vault-book","secrets":[]}'],
    ['engine.facts', 'dev@1', '{"kind":"facts","system":"linux"}'],
];

const written = rows
    .map(([store, key, document]) => `${store}/${key}=${document}`)
    .toSorted((one, other) => (one < other ? -1 : 1));

// value: a memory a build of a stamp made and wrote the rows in, closed, in a folder the engine holds.
async function madeAt(stamped: number, extra: typeof rows = []): Promise<ReturnType<typeof held>> {
    const folder = held();
    const shelf = await open(folder.place, stamped);
    for (const [store, key, document] of [...rows, ...extra]) {
        await shelf.put(context, store, key, encoder.encode(document));
    }
    await shelf.close();
    return folder;
}

// value: the code of the failure an act threw, empty when it threw none.
async function refusal(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return failure(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

function dump(calls: readonly Handler[]): Handler {
    const found = calls.find((one) => one.meta().name === 'memory.dump');
    if (found === undefined) {
        throw new Error('no call memory.dump');
    }
    return found;
}

// value: the stamps a build before this one would have brought forward, a stamp no build ever gave, the stamp beside
// the head's, and the largest a memory carries.
const others = [
    379_964_600, 731_968_855, 1_238_457_447, 1_665_863_805, 440_048_404, 1_300_219_708, 7,
    458_718_311, 2_147_483_647,
];

describe('stamps', () => {
    test('an upgrade keeps explicit refusals next to a different enabled rule', async () => {
        // Given - the first release with switches, with only disk admission enabled
        const choices: typeof rows = [
            ['rules.switches', 'disk', '{"kind":"rule-switch","on":true}'],
            ['rules.switches', 'images', '{"kind":"rule-switch","on":false}'],
            ['rules.switches', 'old-benches', '{"kind":"rule-switch","on":false}'],
        ];
        const { place, dir } = await madeAt(1_405_154_838, choices);

        // When - all the newer releases are applied
        const close = await memory.open(place);
        const kept = await memory.shelf.list(context, 'rules.switches');
        await close();

        // Then - every choice survives byte for byte
        expect(shapeOf(join(dir, 'memory.db'))).toBe(stamp());
        expect(kept).toStrictEqual(
            choices.map(([store, key, document]) => ({
                store,
                key,
                document: encoder.encode(document),
            })),
        );
    });

    test.each(releases.slice(0, -1).map((one) => one.stamp))(
        'upgrading stamp %i loses no row and grants no automatic deletion',
        async (previous) => {
            // Given - an earlier memory with machines and no consent to automatic deletion
            const { place, dir } = await madeAt(previous);

            // When - this build opens the memory through every owed migration
            const close = await memory.open(place);
            const switches = await memory.shelf.list(context, 'rules.switches');
            await close();

            // Then - the upgrade ran, every row is the row it was, and neither old-benches nor images was enabled
            expect(shapeOf(join(dir, 'memory.db'))).toBe(stamp());
            expect(rowsIn(join(dir, 'memory.db'))).toStrictEqual(written);
            expect(switches).toStrictEqual([]);
        },
    );

    // invariant: this build is the ledger's one release, so a memory at the head's stamp is the only one it opens, and
    // it opens it as it is: no step runs, no copy is made, every row is the row it was.
    test('a memory at the stamp of the head opens with every row as it was, and no copy is kept beside it', async () => {
        // Given - a memory made at the head's stamp, holding rows of the program's stores
        const head = releases.at(-1)?.stamp ?? 0;
        const { dir, place } = await madeAt(head);

        // When - the engine of this build opens it and closes it, then the command line reads it
        const shut = await memory.open(place);
        await shut();
        const [calls, closed] = await memory.recall(place);
        const recalled = marshal(await dump(calls).invoke(context, '{}'));
        await closed();

        // Then - the head is this build's stamp, the memory carries it still, and each row reads as it was written
        expect([head, shapeOf(join(dir, 'memory.db'))]).toStrictEqual([stamp(), stamp()]);
        expect(rowsIn(join(dir, 'memory.db'))).toStrictEqual(written);
        expect(rows.filter(([, key]) => !recalled.includes(`"key":"${key}"`))).toStrictEqual([]);
        expect(names(dir)).not.toMatch(/\.bak|\.filling/u);
    });

    // invariant: a memory of any other stamp is refused by the engine and by the read with no engine, before anything
    // is written: its file is the bytes it was, nothing is made beside it, no copy and no companion, and the refusal's
    // repair is the later release, then the fresh start, which sets the memory aside and never removes it.
    test.each(others)(
        'a memory stamped %i is refused and kept, to the byte, with the fresh start offered',
        async (other) => {
            // Given - a memory a build of another stamp made and wrote
            const { dir, place } = await madeAt(other);
            const bytes = readFileSync(join(dir, 'memory.db'));
            const before = names(dir);

            // When - this build's engine opens it, and its command line reads it
            const refused = [
                await refusal(async () => await memory.open(place)),
                await refusal(async () => await memory.recall(place)),
            ];

            // Then - both refuse it as of another shape, and the folder holds the same file, byte for byte, alone
            expect(refused).toStrictEqual([otherShape.code, otherShape.code]);
            expect(readFileSync(join(dir, 'memory.db')).equals(bytes)).toBe(true);
            expect([names(dir), shapeOf(join(dir, 'memory.db'))]).toStrictEqual([before, other]);
            expect(rowsIn(join(dir, 'memory.db'))).toStrictEqual(written);
            expect(otherShape.repair).toMatch(
                /^open the later release .* move into it memory\.db, with memory\.db-wal and .*: nothing is deleted/u,
            );
        },
    );
});
