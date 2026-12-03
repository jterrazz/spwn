import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { filesAt } from '../../../../../engine/specs/extensiontest/__setup__/home.ts';
import { Store as Files } from '../../../internal/infrastructure/files/store.ts';
import { answered, contract } from '../__setup__/contract.ts';
import { folder } from '../__setup__/proofs.ts';
import { Store } from '../__setup__/store.adapter.ts';

describe('gateways', () => {
    test('testTheFilesAreAShelfAndItsValues: the files of a project pass the suite of the gateways', async () => {
        // Given - a project whose store declares each setting in the file of a plugin
        const open = async (
            ...declared: readonly { readonly name: string; readonly values: readonly string[] }[]
        ): Promise<readonly [Files, Files]> => {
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
        };

        // When - the suite is run over it
        const got = await contract(open);

        // Then - it answers what every adapter answers
        expect(got).toStrictEqual(answered);
    });

    test('testTheFakeIsAShelfAndItsValues: the store held in memory passes the suite of the gateways', async () => {
        // Given - a store in memory that declares what it is given
        const open = async (
            ...declared: readonly { readonly name: string; readonly values: readonly string[] }[]
        ): Promise<readonly [Store, Store]> => {
            const store = new Store(...declared);
            return await Promise.resolve([store, store]);
        };

        // When - the suite is run over it
        const got = await contract(open);

        // Then - it answers what every adapter answers
        expect(got).toStrictEqual(answered);
    });
});
