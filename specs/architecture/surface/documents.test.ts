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
            'core/plugin/manifest.schema.json',
            'docs/reference/plugin-manifest.md',
        ]);
        expect(
            generated.map((one) => ({
                path: one.path,
                text: readFileSync(join(root, one.path), 'utf8'),
            })),
        ).toStrictEqual([...generated]);
    });

    test('the page teaches the shape a manifest is read with, and names the retired keys only as gone', () => {
        // Given - the page of the manifest as it is generated
        const page = generatedDocuments()[1]?.text ?? '';
        const [live, gone] = page.split('### The keys that are gone');

        // Then - `install`, `installed-if`, `sudo` and `manager` are keys; the words ADR-030 retired are only refusals
        const keys = ['`install`', '`installed-if`', '`sudo`', '`homebrew`', '`manager`', '`keys`'];
        expect(keys.filter((key) => !(live ?? '').includes(`| ${key}`))).toStrictEqual([]);
        expect(live).not.toMatch(/`(?:methods|installs|present|creates|needs)`/u);
        const retired = ['app.methods', 'app.installs', 'app.from', 'app.present', 'app.needs'];
        expect(retired.filter((key) => !(gone ?? '').includes(`\`${key}\``))).toStrictEqual([]);
    });
});
