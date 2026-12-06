import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../../kernel/failure/failure.ts';
import { otherShape, unmigrated } from '../../../../contract/memory.ts';
import type { Place } from '../../../../contract/memory.ts';
import type { Release } from '../../../domain/releases.ts';
import { disk } from '../driver.ts';
import { copyOf, stamped } from '../forward.ts';
import { file, open } from '../sqlite.ts';
import type { Shelf } from '../sqlite.ts';
import { held, names, outside, rowsIn, shapeOf } from './__setup__/held.ts';
import { ran } from './__setup__/killed.ts';
import { between, earlier, kept, later, ledger, made } from './__setup__/released.ts';

const context = background();
const decoder = new TextDecoder();
const writer = join(import.meta.dir, '__fixtures__/writer.ts');

// value: the code of the failure an act threw, empty when it threw none.
async function code(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return failure(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

// value: every row a shelf holds, as `store/key=document`, the shelf closed after.
async function rowsOf(shelf: Shelf): Promise<readonly string[]> {
    const rows = await shelf.all(context);
    await shelf.close();
    return rows.map((row) => `${row.store}/${row.key}=${decoder.decode(row.document)}`);
}

async function opened(place: Place, stamp: number, releases: readonly Release[]): Promise<Shelf> {
    return await open(place, stamp, disk, releases);
}

function copies(dir: string): readonly string[] {
    return readdirSync(dir).filter((name) => name.endsWith('.bak'));
}

describe('forward', () => {
    test('a copy is named for the shape of the memory it holds and the time it was kept, in UTC, to the second', () => {
        // Given - a time
        const at = new Date(Date.UTC(2026, 11, 6, 10, 15, 0, 482));

        // Then - its words and the name of a copy kept then
        expect([stamped(at), copyOf(21, at)]).toStrictEqual([
            '20261206T101500Z',
            'memory.db.shape-21.20261206T101500Z.bak',
        ]);
    });

    // invariant: the last release opens a memory of an earlier one by bringing it forward through every release
    // between, in one step, after a copy of it as it was is kept beside it at 0600, named for its shape.
    test('a memory of an earlier release is copied, then brought through every release between to the last in one step', async () => {
        // Given - a memory release A made and closed
        const { dir, place } = held();
        await made(place, earlier);

        // When - the release C opens it
        const rows = await rowsOf(await opened(place, later, ledger()));
        const [name = 'none'] = copies(dir);
        const copy = join(dir, name);

        // Then - it carries C's stamp and the rows B then C rewrote, and one copy holds A's stamp and rows, at 0600
        expect([shapeOf(join(dir, file)), rows]).toStrictEqual([
            later,
            ['probe.moved/k1=one+b+c', 'probe.moved/k2=two+b+c'],
        ]);
        expect(name).toMatch(/^memory\.db\.shape-21\.\d{8}T\d{6}Z\.bak$/u);
        expect([lstatSync(copy).mode % 0o1000, shapeOf(copy), rowsIn(copy)]).toStrictEqual([
            0o600,
            earlier,
            kept,
        ]);
        expect(names(dir)).toBe(`${file} ${name}`);
    });

    test('a step that throws leaves the memory as it was, to the byte, keeps the copy, and refuses as unmigrated', async () => {
        // Given - a memory release A made, and a release C whose step throws
        const { dir, place } = held();
        await made(place, earlier);
        const bytes = readFileSync(join(dir, file));
        const broken = ledger(() => {
            throw new Error('the step of C broke');
        });

        // When - the release C opens it
        const refused = await code(async () => await opened(place, later, broken));

        // Then - it is refused as unmigrated, its file is A's to the byte, and the copy is kept
        expect(refused).toBe(unmigrated.code);
        expect(readFileSync(join(dir, file)).equals(bytes)).toBe(true);
        expect([shapeOf(join(dir, file)), rowsIn(join(dir, file))]).toStrictEqual([earlier, kept]);
        expect(copies(dir)).toHaveLength(1);
    });

    // invariant: a build that is not the ledger's head brings nothing forward, so a memory of an earlier release is
    // refused and left as it was, like one of a later release.
    test.each([
        ['an earlier release opened by a build of development', earlier, 99],
        ['an earlier release opened by a release that is not the last', earlier, between],
        ['a later release opened by an earlier one', later, between],
    ])(
        'a memory no step brings forward is refused, every byte as it was: %s',
        async (_, memory, build) => {
            // Given - a memory made at a stamp
            const { dir, place } = held();
            await made(place, memory);
            const listed = names(dir);
            const bytes = readFileSync(join(dir, file));

            // When - a build of another stamp opens it
            const refused = await code(async () => await opened(place, build, ledger()));

            // Then - it is refused as of another shape, and the folder is as it was
            expect(refused).toBe(otherShape.code);
            expect([readFileSync(join(dir, file)).equals(bytes), names(dir)]).toStrictEqual([
                true,
                listed,
            ]);
        },
    );

    test('a release killed with no warning inside the step that brings the memory forward leaves it at its release', async () => {
        // Given - a memory release A made, its bytes, and the release C killed inside its step
        const { dir, place } = held();
        await made(place, earlier);
        const bytes = readFileSync(join(dir, file));
        const reached = await ran(writer, dir, 'migrating');
        const untouched = readFileSync(join(dir, file)).equals(bytes);

        // When - the release A opens it again
        const rows = await rowsOf(await open(place, earlier));
        const integrity = outside(
            join(dir, file),
            (database) =>
                database.query<{ integrity_check: string }, []>('PRAGMA integrity_check').get()
                    ?.integrity_check,
        );

        // Then - nothing of the step landed: A's bytes before the opening, A's rows and stamp after it, whole
        expect([reached, untouched]).toStrictEqual([true, true]);
        expect([shapeOf(join(dir, file)), rows, integrity]).toStrictEqual([earlier, kept, 'ok']);
    }, 60_000);
});
