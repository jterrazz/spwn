import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { filesAt } from '../../../../../../engine/specs/extensiontest/__setup__/home.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import type { Data } from '../../../application/gateway/contract.ts';
import { forgotten, Kept } from '../kept.ts';

// value: a fresh data folder of an engine that stands, and its files, opened and made alike.
async function data(): Promise<{ readonly at: string; readonly files: Data }> {
    const at = mkdtempSync(join(tmpdir(), 'setting-kept-'));
    process.once('exit', () => {
        rmSync(at, { force: true, recursive: true });
    });
    const files = await filesAt(at);
    return {
        at,
        files: {
            made: async () => await Promise.resolve(files),
            open: async () => await Promise.resolve(files),
        },
    };
}

// value: a data folder not made yet, which a write makes below a fresh folder, and whether it was made.
async function unmade(): Promise<{ readonly at: string; readonly files: Data }> {
    const { at } = await data();
    const below = await filesAt(at);
    let made: Awaited<ReturnType<typeof filesAt>> | undefined;
    return {
        at: join(at, 'data'),
        files: {
            made: async (context) => {
                await below.private(context, 'data');
                made = await filesAt(join(at, 'data'));
                return made;
            },
            open: async () => await Promise.resolve(made),
        },
    };
}

// value: the creation each machine's record says, by its name, as the test sets it; a name no record holds rejects.
function records(
    creations: Map<string, string>,
): (context: unknown, machine: string) => Promise<string> {
    return async (_context, machine) => {
        const creation = creations.get(machine);
        if (creation === undefined) {
            throw new Error(`no record of ${machine}`);
        }
        return await Promise.resolve(creation);
    };
}

describe('kept', () => {
    // invariant: an engine with no project keeps the values of a machine by its creation, never its name (plan
    // amendment 202): a machine made again under the same name starts with no values.
    test('a machine made again under the same name starts with no values, its first creation kept apart', async () => {
        // Given - the data folder of an engine, and `dev` made once
        const { at, files } = await data();
        const creations = new Map([['dev', 'dev@20261207T100000Z']]);
        const values = new Kept(files, records(creations));
        await values.set('dev', 'timezone', 'utc');

        // When - `dev` is made again, and its value read
        creations.set('dev', 'dev@20261207T110000Z');
        const again = await values.get('dev', 'timezone');

        // Then - the new `dev` holds none, and the first creation's values are in its own file of `settings`
        expect([again, readdirSync(join(at, 'settings'))]).toStrictEqual([
            ['', false],
            ['dev@20261207T100000Z.json'],
        ]);
    });

    test('a machine renamed keeps its values: they are kept by its creation', async () => {
        // Given - `dev` made, its timezone set
        const { files } = await data();
        const creations = new Map([['dev', 'dev@20261207T100000Z']]);
        const values = new Kept(files, records(creations));
        await values.set('dev', 'timezone', 'utc');

        // When - the machine is called `bench` now, its record the same
        creations.delete('dev');
        creations.set('bench', 'dev@20261207T100000Z');
        const renamed = await values.get('bench', 'timezone');

        // Then - its value is read under its new name
        expect(renamed).toStrictEqual(['utc', true]);
    });

    // invariant: a creation deleted has its own values forgotten, and no other creation's, of its id or of another
    // machine (plan amendment 206); a bare id forgets nothing, and a data folder that never kept a value forgets nothing.
    test('a creation forgotten loses its own values, and no other creation of its id nor any other machine its own', async () => {
        // Given - values kept for two creations of `dev` and for `dev-2`, and a data folder that kept none
        const { at, files } = await data();
        const creations = new Map([
            ['dev', 'dev@20261207T100000Z'],
            ['dev-2', 'dev-2@20261207T100000Z'],
        ]);
        const values = new Kept(files, records(creations));
        await values.set('dev', 'timezone', 'utc');
        await values.set('dev-2', 'timezone', 'utc');
        creations.set('dev', 'dev@20261207T110000Z');
        await values.set('dev', 'timezone', 'europe/paris');
        const empty = await data();

        // When - the second creation of `dev` is forgotten in both, then the bare id `dev`
        await forgotten(files, background(), 'dev@20261207T110000Z');
        await forgotten(empty.files, background(), 'dev@20261207T110000Z');
        await forgotten(files, background(), 'dev');

        // Then - the first creation of `dev` and `dev-2` keep their values, and the empty folder holds nothing
        expect([
            readdirSync(join(at, 'settings')).toSorted(),
            existsSync(join(empty.at, 'settings')),
        ]).toStrictEqual([['dev-2@20261207T100000Z.json', 'dev@20261207T100000Z.json'], false]);
    });

    // invariant: a data folder not made yet holds no values and forgets nothing, and is made by the first value written.
    test('a data folder not made yet reads no value and forgets nothing, then is made by the first value set', async () => {
        // Given - an engine whose data folder is not made yet
        const { at, files } = await unmade();
        const values = new Kept(files, records(new Map([['dev', 'dev@20261207T100000Z']])));

        // When - a value is read and the machine forgotten, then a value set
        const before = await values.get('dev', 'timezone');
        await forgotten(files, background(), 'dev');
        const unmadeThen = existsSync(at);
        await values.set('dev', 'timezone', 'utc');

        // Then - nothing was read nor made before the set, and the set made the folder with the value's file
        expect([before, unmadeThen, readdirSync(join(at, 'settings'))]).toStrictEqual([
            ['', false],
            false,
            ['dev@20261207T100000Z.json'],
        ]);
    });
});
