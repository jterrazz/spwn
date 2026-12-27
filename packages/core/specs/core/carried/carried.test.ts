import { settled } from '@spwn/test/double';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { compose, disk, releases, stamp } from '../../../engine/memory/composition.ts';
import { otherShape } from '../../../engine/memory/contract/memory.ts';
import {
    held,
    rowsIn,
    shapeOf,
} from '../../../engine/memory/internal/infrastructure/sqlite/__tests__/__setup__/held.ts';
import { open } from '../../../engine/memory/internal/infrastructure/sqlite/sqlite.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../kernel/failure/failure.ts';
import { open as book } from '../../../kernel/record/record.ts';
import { inventory, store as machines } from '../../../machine/machine/composition.ts';
import { store as installs } from '../../../machine/plugin/composition.ts';
import { installDocument } from '../../../machine/plugin/contract/documents.ts';
import { fleet, released } from '../__setup__/machines.ts';

const context = background();
const encoder = new TextEncoder();
const digest = `sha256:${'0'.repeat(64)}`;

type Row = readonly [store: string, key: string, document: string];

const box =
    '{"kind":"machine-record","id":"dev","name":"dev","image":"ubuntu","system":"linux","made":"2026-12-01T00:00:00Z"';
const install = `{"kind":"install","machine":"dev@20261201T000000Z","plugin":"tool","way":"script","names":["tool"],"added":["tool"],"source":"${digest}"`;
const on = 'tool on dev@20261201T000000Z';

// value: what a build wrote of one machine, one plugin and one secret: before an install said what it runs, after, and
// as a build of development that kept the owner's last word wrote them, on the shape of 0.17.
const before: readonly Row[] = [
    ['machine.machines', 'dev', `${box}}`],
    ['plugins.installs', on, `${install}}`],
];
const after: readonly Row[] = [
    ['machine.machines', 'dev', `${box}}`],
    ['plugins.installs', on, `${install},"runs":"${digest}"}`],
    [
        'vault.book',
        'book',
        '{"kind":"vault-book","secrets":[{"name":"deploy","kind":"token","granted":["dev@20261201T000000Z"],"added":"2026-12-01T00:00:00Z"}]}',
    ],
];
const worded: readonly Row[] = [
    ['machine.machines', 'dev', `${box},"word":"running"}`],
    ['plugins.installs', on, `${install}}`],
];

// value: the stamp of the build of development, which no release ever carried.
const development = 518_740_176;

function stampOf(release: string): number {
    const found = releases.find((one) => one.release === release);
    if (found === undefined) {
        throw new Error(`the ledger holds no ${release}`);
    }
    return found.stamp;
}

// value: a memory a build of a stamp made, wrote and closed.
async function madeAt(stamped: number, rows: readonly Row[]): Promise<ReturnType<typeof held>> {
    const folder = held();
    const shelf = await open(folder.place, stamped);
    for (const [store, key, document] of rows) {
        await shelf.put(context, store, key, encoder.encode(document));
    }
    await shelf.close();
    return folder;
}

const lines = (rows: readonly Row[]): readonly string[] =>
    rows.map(([store, key, document]) => `${store}/${key}=${document}`);

const memory = compose({ driver: disk, stores: [machines, installs] });

afterEach(settled);

describe('carried', () => {
    afterEach(released);

    test.each([
        ['0.17', before, undefined],
        ['0.18', after, digest],
    ] as const)(
        'testAMemoryOfAnEarlierShapeLosesNothing: a memory at %s keeps every row, and each is read as it was written',
        async (release, rows, runs) => {
            // Given - a memory that release made
            const { dir, place } = await madeAt(stampOf(release), rows);

            // When - this build opens it, reads its machines and its installs, and the composed core lists them
            const close = await memory.open(place);
            const [machine, ...others] = await inventory(memory.shelf, context);
            const [read, damaged] = await book(installs, installDocument, memory.shelf).list(
                context,
            );
            const carried = await memory.shelf.all(context);
            await close();
            const guest = { name: 'dev', recorded: false, running: false };
            const core = await fleet([guest], { planted: carried });
            const [listed, out] = await core.run('machines', 'list');

            // Then - every row is there to the byte, no machine has a word of its owner, and the install says what it said
            expect([shapeOf(join(dir, 'memory.db')), rowsIn(join(dir, 'memory.db'))]).toStrictEqual(
                [stamp(), lines(rows)],
            );
            expect([machine?.id, others, damaged]).toStrictEqual(['dev', [], []]);
            expect([listed, out.includes('dev')]).toStrictEqual([0, true]);
            expect(read.map(({ document }) => [document.plugin, document.runs])).toStrictEqual([
                ['tool', runs],
            ]);
        },
    );

    // invariant: the ledger names what shipped alone. A memory of a build of development is no release's: it is refused
    // and kept, never read by the shape of another.
    test('testAMemoryOfABuildOfDevelopmentIsKept: one that already held the last word is refused, and left to the byte', async () => {
        // Given - a memory the build of development made
        const { dir, place } = await madeAt(development, worded);
        const bytes = readFileSync(join(dir, 'memory.db'));

        // When - this build opens it
        const refused = await memory
            .open(place)
            .then(() => 'opened')
            .catch((error: unknown) => failure(error)?.mode.code);

        // Then - it is said to be of another shape, and every row is there
        expect(refused).toBe(otherShape.code);
        expect(readFileSync(join(dir, 'memory.db')).equals(bytes)).toBe(true);
        expect(rowsIn(join(dir, 'memory.db'))).toStrictEqual(lines(worded));
    });
});
