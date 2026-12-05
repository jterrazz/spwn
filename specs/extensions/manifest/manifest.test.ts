import { manifest } from '@spwn/core/engine/extensiontest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const extensions = resolve(import.meta.dir, '../../../extensions');

type Value = Parameters<typeof manifest>[0];

// value: every extension of the tree written in TypeScript, by its folder: the one whose `extension.ts` stands beside
// its `extension.yaml`.
const ported = readdirSync(extensions, { withFileTypes: true })
    .filter(
        (entry) => entry.isDirectory() && existsSync(join(extensions, entry.name, 'extension.ts')),
    )
    .map((entry) => entry.name)
    .toSorted();

function isValue(exported: unknown): exported is () => Value {
    return typeof exported === 'function';
}

// invariant: an extension's value is the function its `extension.ts` exports under the extension's own name, loaded by
// its path, so this proof names no extension and none written in TypeScript is left out.
async function valueOf(name: string): Promise<undefined | Value> {
    const loaded: unknown = await import(join(extensions, name, 'extension.ts'));
    const exported: unknown =
        typeof loaded === 'object' && loaded !== null ? Reflect.get(loaded, name) : undefined;
    return isValue(exported) ? exported() : undefined;
}

describe('manifest', () => {
    test('every extension of the tree writes the extension.yaml beside it, byte for byte, and none is left out', async () => {
        // Given - every extension written in TypeScript, each loaded by its folder
        const written: [string, string][] = [];

        // When - each one's manifest is written from its value
        for (const name of ported) {
            const value = await valueOf(name);
            written.push([name, value === undefined ? 'no value' : manifest(value)]);
        }

        // Then - the specimen is among them, and each manifest is the file beside it
        expect([ported.includes('example'), written]).toStrictEqual([
            true,
            ported.map((name) => [
                name,
                readFileSync(join(extensions, name, 'extension.yaml'), 'utf8'),
            ]),
        ]);
    });

    test('every extension of the tree declares the kinds of machine it runs on, so none is offered where it cannot read (plan amendment 158)', async () => {
        // Given - every extension written in TypeScript, each loaded by its folder
        const undeclared: string[] = [];

        // When - each one's kinds are read from its value
        for (const name of ported) {
            const value = await valueOf(name);
            if ((value?.runsOn ?? []).length === 0) {
                undeclared.push(name);
            }
        }

        // Then - none leaves them out
        expect([ported.length > 0, undeclared]).toStrictEqual([true, []]);
    });
});
