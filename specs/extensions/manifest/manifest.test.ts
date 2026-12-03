import { manifest } from '@spwn/core/engine/extensiontest';
import type { Extension } from '@spwn/core/extension';
import { example } from '@spwn/extensions/example';
import { storage } from '@spwn/extensions/storage';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const extensions = resolve(import.meta.dir, '../../../extensions');

// value: every extension of the tree written in TypeScript, by its folder: the one whose `extension.ts` stands beside
// its `extension.yaml`.
const ported = readdirSync(extensions, { withFileTypes: true })
    .filter(
        (entry) => entry.isDirectory() && existsSync(join(extensions, entry.name, 'extension.ts')),
    )
    .map((entry) => entry.name)
    .toSorted();

// value: the value of each extension written in TypeScript, by its folder, imported by its name. The core names no
// extension but its specimen (I-01), so the whole tree's manifests are held here, where every extension may be named:
// an extension whose folder holds an `extension.ts` and is not listed here fails the test below, so none is left unheld.
const values: Readonly<Record<string, () => Extension>> = { example, storage };

describe('manifest', () => {
    test('every extension of the tree writes the extension.yaml beside it, byte for byte, and none is left out', () => {
        // Given - every extension written in TypeScript, and its value

        // Then - each is listed by its name, and its manifest is the file beside it
        expect(Object.keys(values).toSorted()).toStrictEqual(ported);
        expect(
            Object.entries(values)
                .toSorted(([one], [other]) => one.localeCompare(other))
                .map(([name, value]) => [name, manifest(value())]),
        ).toStrictEqual(
            ported.map((name) => [
                name,
                readFileSync(join(extensions, name, 'extension.yaml'), 'utf8'),
            ]),
        );
    });
});
