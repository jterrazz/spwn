import { manifest } from '@spwn/core/engine/extensiontest';
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const extensions = resolve(import.meta.dir, '../../../../packages/extensions');

type Value = Parameters<typeof manifest>[0];

// value: every extension of the tree written in TypeScript, by its folder: the one whose `extension.ts` stands beside
// its `extension.yaml`.
export const ported = readdirSync(extensions, { withFileTypes: true })
    .filter(
        (entry) => entry.isDirectory() && existsSync(join(extensions, entry.name, 'extension.ts')),
    )
    .map((entry) => entry.name)
    .toSorted();

export const fileOf = (name: string): string => join(extensions, name, 'extension.yaml');

function isValue(exported: unknown): exported is () => Value {
    return typeof exported === 'function';
}

// invariant: an extension's value is the function its `extension.ts` exports under the extension's own name, loaded by
// its path, so no extension is named here and one that exports none is refused.
export async function manifestOf(name: string): Promise<string> {
    const loaded: unknown = await import(join(extensions, name, 'extension.ts'));
    const exported: unknown =
        typeof loaded === 'object' && loaded !== null ? Reflect.get(loaded, name) : undefined;
    if (!isValue(exported)) {
        throw new Error(
            `refused: packages/extensions/${name}/extension.ts exports no function named ${name}`,
        );
    }
    return manifest(exported());
}
