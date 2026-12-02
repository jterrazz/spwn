import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { RefusedError } from './refused.ts';

// value: a folder of data the package read: the path a refusal names it by, and each of its files by its path inside it.

export interface Folder {
    readonly files: Readonly<Record<string, string>>;
    readonly path: string;
}

const packages = new WeakSet<Folder>();
const extensions = new WeakSet<Folder>();

function read(at: string, label: string): Folder {
    const files: Record<string, string> = {};
    const found = readdirSync(at, { recursive: true, encoding: 'utf8' }).toSorted();
    for (const file of found) {
        if (statSync(join(at, file)).isFile()) {
            files[file] = readFileSync(join(at, file), 'utf8');
        }
    }
    return Object.freeze({ files: Object.freeze(files), path: label });
}

// invariant: nothing exported seals a value handed in: a seal is had by the package reading the files at a path its
// caller names, so a folder whose files a caller wrote in a literal, a spread or a copy is no folder the package took,
// and a forged one exists on disk, where a diff shows it. The seals are two: the package's data, which a machine is
// held to, and an extension's folder, which `defineExtension` takes; neither stands for the other.

export function loadPackageData(at: string, label: string): Folder {
    const made = read(at, label);
    packages.add(made);
    return made;
}

export function loadExtensionFolder(at: string, label: string): Folder {
    const made = read(at, label);
    extensions.add(made);
    return made;
}

// value: the package's data written in memory, for the package's own proofs of its strictness alone: it is reached by a
// relative import from `emulate/specs/emulator/`, and the package's API does not export it.

export function memoryPackageData(files: Readonly<Record<string, string>>, label: string): Folder {
    const made: Folder = Object.freeze({ files: Object.freeze({ ...files }), path: label });
    packages.add(made);
    return made;
}

export function isPackageData(folder: Folder): boolean {
    return packages.has(folder);
}

export function requireExtensionFolder(folder: Folder): void {
    if (!extensions.has(folder)) {
        throw new RefusedError(
            `the folder of an extension, ${folder.path}, was not read by the package: loadExtensionFolder reads it from a path, and a literal, a copy or the package's data is refused`,
        );
    }
}
