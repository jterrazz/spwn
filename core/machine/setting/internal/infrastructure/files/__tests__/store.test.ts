import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { filesAt } from '../../../../../../engine/specs/extensiontest/__setup__/home.ts';
import type { Declared } from '../../../domain/setting.ts';
import { Store } from '../store.ts';

const zone: Declared = { name: 'timezone', values: ['utc', 'europe/paris'] };

// value: the files of a fresh project whose store declares each setting in the file of a plugin of its name.
async function project(...declared: readonly Declared[]): Promise<Store> {
    const root = mkdtempSync(join(tmpdir(), 'setting-files-'));
    process.once('exit', () => {
        rmSync(root, { force: true, recursive: true });
    });
    mkdirSync(join(root, 'store/plugins'), { recursive: true });
    for (const setting of declared) {
        writeFileSync(
            join(root, `store/plugins/${setting.name}.yaml`),
            `kind: plugin\nsettings:\n    - name: ${setting.name}\n      values: [${setting.values.join(', ')}]\n`,
            { mode: 0o644 },
        );
    }
    return new Store(await filesAt(root));
}

describe('store', () => {
    test('testTheFilesAreAShelfAndItsValues: the files of a project pass the suite every adapter of the gateways passes', async () => {
        // Given - a project whose store declares one setting, and two that declare none
        const shelf = await project(zone);
        const values = await project();
        const emptied = await project();

        // When - a declared setting and one nothing declares are read, a value set twice, and one set then taken back
        const found = await shelf.setting('timezone');
        const { 1: unfound } = await shelf.setting('hostname');
        await values.set('dev', 'timezone', 'utc');
        await values.set('dev', 'timezone', 'europe/paris');
        const own = await values.get('dev', 'timezone');
        const { 1: other } = await values.get('lab', 'timezone');
        await emptied.set('dev', 'timezone', 'utc');
        await emptied.unset('dev', 'timezone');
        const { 1: gone } = await emptied.get('dev', 'timezone');
        const received: unknown[] = [found, unfound, own, other, gone];

        // Then - the setting is found with its values, a value is read back for its machine alone, and one taken back is gone
        expect(received).toStrictEqual([[zone, true], false, ['europe/paris', true], false, false]);
    });
});
