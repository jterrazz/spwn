import { readFileSync } from 'node:fs';

import { fileOf, manifestOf, ported } from './__setup__/written.ts';

describe('manifest', () => {
    test('every extension of the tree writes the extension.yaml beside it, byte for byte, and none is left out: `make generate` writes them', async () => {
        // Given - every extension written in TypeScript, each loaded by its folder
        const written: [string, string][] = [];

        // When - each one's manifest is written from its value
        for (const name of ported) {
            written.push([name, await manifestOf(name)]);
        }

        // Then - the specimen is among them, and each manifest is the file beside it
        expect([ported.includes('example'), written]).toStrictEqual([
            true,
            ported.map((name) => [name, readFileSync(fileOf(name), 'utf8')]),
        ]);
    });
});
