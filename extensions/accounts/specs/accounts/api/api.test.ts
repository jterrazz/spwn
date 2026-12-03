import { conformances, manifest } from '@spwn/core/engine/extensiontest';
import { accounts } from '@spwn/extensions/accounts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = join(import.meta.dir, '../../..');

describe('api', () => {
    test('testTheExtensionConformsToTheAPI: accounts conforms to every concept of the API', async () => {
        // Given - the extension, and each concept of the API
        const concepts = conformances(accounts());

        // When - each concept is run on it
        const refused: Record<string, readonly string[]> = {};
        for (const [name, refusals] of concepts) {
            const said = await refusals();
            if (said.length > 0) {
                refused[name] = said;
            }
        }

        // Then - none says anything against it
        expect(refused).toStrictEqual({});
    });

    test('the manifest of the value is the extension.yaml beside it, byte for byte', () => {
        // Given - the extension's value, and the manifest the owner reads

        // When - the core writes the value's manifest
        const written = manifest(accounts());

        // Then - it is the file, so a widening of its grants, plans, home or far commands is a line of its diff
        expect(written).toBe(readFileSync(join(folder, 'extension.yaml'), 'utf8'));
    });
});
