import { manifest } from '@spwn/core/engine/extensiontest';
import { basename, join, resolve } from 'node:path';

import { extensionFolders, filesOnDisk } from '../../../__setup__/files.ts';

const root = resolve(import.meta.dir, '../../../..');

type Value = Parameters<typeof manifest>[0];

// value: every extension of the tree written in TypeScript, by its folder: the one whose `extension.ts` stands beside
// its `extension.yaml`.
const folders = new Map(
    extensionFolders(filesOnDisk(root)).map((folder) => [basename(folder), join(root, folder)]),
);

export const ported = [...folders.keys()].toSorted();

const folderOf = (name: string): string => folders.get(name) ?? '';

export const fileOf = (name: string): string => join(folderOf(name), 'extension.yaml');

function isValue(exported: unknown): exported is () => Value {
    return typeof exported === 'function';
}

// invariant: an extension's value is the function its `extension.ts` exports under the extension's own name, loaded by
// its path, so no extension is named here and one that exports none is refused.
export async function manifestOf(name: string): Promise<string> {
    const loaded: unknown = await import(join(folderOf(name), 'extension.ts'));
    const exported: unknown =
        typeof loaded === 'object' && loaded !== null ? Reflect.get(loaded, name) : undefined;
    if (!isValue(exported)) {
        throw new Error(
            `refused: ${folderOf(name)}/extension.ts exports no function named ${name}`,
        );
    }
    return manifest(exported());
}
