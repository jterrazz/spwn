import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { generatedDocuments } from './__setup__/documents.ts';
import { root } from './__setup__/emit.ts';

describe('documents', () => {
    test('the JSON Schema and the page of the manifest are what its description generates, byte for byte', () => {
        // Given - each file generated from the description of the manifest
        const generated = generatedDocuments();

        // Then - each committed file is its text, so `make generate` changes none
        expect(generated.map((one) => one.path)).toStrictEqual([
            'packages/core/plugin/manifest.schema.json',
            'docs/reference/plugin-manifest.md',
        ]);
        expect(
            generated.map((one) => ({
                path: one.path,
                text: readFileSync(join(root, one.path), 'utf8'),
            })),
        ).toStrictEqual([...generated]);
    });

    test('the page teaches the shape a manifest is read with, and no key that is gone', () => {
        // Given - the page of the manifest as it is generated
        const page = generatedDocuments()[1]?.text ?? '';

        // Then - `install`, `installed-if`, `sudo` and `manager` are keys, and the page lists no key as gone
        const keys = ['`install`', '`installed-if`', '`sudo`', '`homebrew`', '`manager`', '`keys`'];
        expect(keys.filter((key) => !page.includes(`| ${key}`))).toStrictEqual([]);
        expect(page).not.toContain('The keys that are gone');
    });
});
