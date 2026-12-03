import { manifest } from '@spwn/core/engine/extensiontest';
import type { Extension } from '@spwn/core/extension';
import { automations } from '@spwn/extensions/automations';
import { awake } from '@spwn/extensions/awake';
import { example } from '@spwn/extensions/example';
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

// value: the value of each extension written in TypeScript, by its folder, imported by its name: an extension whose
// folder holds an `extension.ts` and is not listed here fails the test below, so none is left unheld. The proofs of the
// core may name the specimen alone, so the tree's every extension is held here, as the oracle's rules held it
// (`__legacy__/go/specs/architecture/skeleton/skeleton_test.go:98`).
const values: Readonly<Record<string, () => Extension>> = { automations, awake, example };

describe('manifests', () => {
    test('every extension of the tree writes the extension.yaml beside it, byte for byte, and none is left out', () => {
        // Given - every extension written in TypeScript, and its value

        // Then - each is listed by its name, and its manifest is the file beside it
        expect(Object.keys(values).toSorted()).toStrictEqual(ported);
        expect(ported.map((name) => [name, manifest(values[name]?.() ?? example())])).toStrictEqual(
            ported.map((name) => [
                name,
                readFileSync(join(extensions, name, 'extension.yaml'), 'utf8'),
            ]),
        );
    });
});
