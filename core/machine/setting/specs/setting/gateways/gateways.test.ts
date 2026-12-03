import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { filesAt } from '../../../../../engine/specs/extensiontest/__setup__/home.ts';
import type { Shelf, Values } from '../../../internal/application/gateway/contract.ts';
import type { Declared } from '../../../internal/domain/setting.ts';
import { Store as Files } from '../../../internal/infrastructure/files/store.ts';
import { folder } from '../__setup__/proofs.ts';
import { Store } from '../__setup__/shelf.adapter.ts';

// value: what one adapter of the gateways is opened as: a shelf that declares exactly the settings given, and values
// that hold nothing.
type Open = (...declared: readonly Declared[]) => Promise<readonly [Shelf, Values]>;

const zone: Declared = { name: 'timezone', values: ['utc', 'europe/paris'] };

// invariant: every adapter passes this suite, the fake included: a declared setting is found with the values it takes,
// one nothing declares is not, a value is read back for its machine alone, and a value taken back is no longer set.
async function contract(open: Open): Promise<readonly unknown[]> {
    const [shelf] = await open(zone);
    const found = await shelf.setting('timezone');
    const [missing] = await open(zone);
    const { 1: unfound } = await missing.setting('hostname');
    const [, values] = await open();
    await values.set('dev', 'timezone', 'utc');
    await values.set('dev', 'timezone', 'europe/paris');
    const own = await values.get('dev', 'timezone');
    const { 1: other } = await values.get('lab', 'timezone');
    const [, emptied] = await open();
    await emptied.set('dev', 'timezone', 'utc');
    await emptied.unset('dev', 'timezone');
    const { 1: gone } = await emptied.get('dev', 'timezone');
    return [found, unfound, own, other, gone];
}

// value: what every adapter answers the suite.
const answered: readonly unknown[] = [[zone, true], false, ['europe/paris', true], false, false];

// value: the files of a fresh project whose store declares each setting in the file of a plugin of its name.
async function project(...declared: readonly Declared[]): Promise<readonly [Files, Files]> {
    const root = folder();
    mkdirSync(join(root, 'store/plugins'), { recursive: true });
    for (const setting of declared) {
        writeFileSync(
            join(root, `store/plugins/${setting.name}.yaml`),
            `kind: plugin\nsettings:\n    - name: ${setting.name}\n      values: [${setting.values.join(', ')}]\n`,
            { mode: 0o644 },
        );
    }
    const store = new Files(await filesAt(root));
    return [store, store];
}

// value: a store in memory that declares what it is given.
async function memory(...declared: readonly Declared[]): Promise<readonly [Store, Store]> {
    const store = new Store(...declared);
    return await Promise.resolve([store, store]);
}

describe('gateways', () => {
    test('testTheFilesAreAShelfAndItsValues: the files of a project pass the suite of the gateways', async () => {
        // Given - a project whose store declares each setting in the file of a plugin

        // When - the suite is run over it
        const got = await contract(project);

        // Then - it answers what every adapter answers
        expect(got).toStrictEqual(answered);
    });

    test('testTheFakeIsAShelfAndItsValues: the store held in memory passes the suite of the gateways', async () => {
        // Given - a store in memory that declares what it is given

        // When - the suite is run over it
        const got = await contract(memory);

        // Then - it answers what every adapter answers
        expect(got).toStrictEqual(answered);
    });
});
