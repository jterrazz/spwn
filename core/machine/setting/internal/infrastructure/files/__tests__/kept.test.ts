import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { filesAt } from '../../../../../../engine/specs/extensiontest/__setup__/home.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { forgotten, Kept } from '../kept.ts';

// value: a fresh data folder of an engine, and its files.
async function data(): Promise<{
    readonly at: string;
    readonly files: Awaited<ReturnType<typeof filesAt>>;
}> {
    const at = mkdtempSync(join(tmpdir(), 'setting-kept-'));
    process.once('exit', () => {
        rmSync(at, { force: true, recursive: true });
    });
    return { at, files: await filesAt(at) };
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

    // invariant: a machine deleted has the values of every creation of its id forgotten, and no other machine's (plan
    // amendment 202); a data folder that never kept a value forgets nothing.
    test('a machine forgotten loses the values of each of its creations, and no other machine its own', async () => {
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

        // When - `dev` is forgotten in both
        await forgotten(files, background(), 'dev');
        await forgotten(empty.files, background(), 'dev');

        // Then - only `dev-2` keeps its values, and the empty folder holds nothing
        expect([
            readdirSync(join(at, 'settings')),
            existsSync(join(empty.at, 'settings')),
        ]).toStrictEqual([['dev-2@20261207T100000Z.json'], false]);
    });
});
