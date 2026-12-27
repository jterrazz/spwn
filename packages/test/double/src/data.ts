import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { RefusedError } from './refused.ts';

// value: a folder of data the package read: the path a refusal names it by, and each of its files by its path inside it.

export interface Folder {
    readonly files: Readonly<Record<string, string>>;
    readonly path: string;
}

type Kind = 'extension' | 'package';

// invariant: a folder is the package's own only when it holds a private field no code outside this module can write or
// patch: `#kind in value` is syntax, so a literal, a copy, a spread and a value whose prototype or sets were changed all
// lack it, and the field says whether the folder is the package's data or an extension's. Nothing outside this module
// constructs one: the constructor takes a key only this module holds, so a subclass or a call through an instance's
// `constructor` is refused, and the instance does not reach its class by `constructor` at all.

const key = Symbol('made');

class Made implements Folder {
    readonly #kind: Kind;
    readonly files: Readonly<Record<string, string>>;
    readonly path: string;

    constructor(token: symbol, kind: Kind, files: Readonly<Record<string, string>>, path: string) {
        if (token !== key) {
            throw new RefusedError(
                'a folder is made by the package reading files at a path: the class that holds one is constructed by its own module alone',
            );
        }
        this.#kind = kind;
        this.files = Object.freeze({ ...files });
        this.path = path;
        Object.freeze(this);
    }

    static of(value: Folder, kind: Kind): boolean {
        return typeof value === 'object' && #kind in value && value.#kind === kind;
    }
}

Object.defineProperty(Made.prototype, 'constructor', { value: undefined });

function read(at: string): Record<string, string> {
    const files: Record<string, string> = {};
    for (const file of readdirSync(at, { encoding: 'utf8', recursive: true }).toSorted()) {
        if (statSync(join(at, file)).isFile()) {
            files[file] = readFileSync(join(at, file), 'utf8');
        }
    }
    return files;
}

// invariant: nothing exported seals a value handed in: a seal is had by the package reading the files at a path its
// caller names, so a folder whose files a caller wrote in a literal, a spread or a copy is no folder the package took,
// and a forged one exists on disk. The seals are two: the package's data, which a machine is held to, and an
// extension's folder, which `defineExtension` takes; neither stands for the other.

export function readPackageData(at: string, label: string): Folder {
    return new Made(key, 'package', read(at), label);
}

// value: where an extension's ledgers may be read from: its own `packages/extensions/<domain>/<name>/specs/programs`, or the folder of a
// fixture of the emulator's own tests; the real path, symlinks followed, inside the root of the repository.

const root = join(import.meta.dir, '..', '..', '..', '..');
const homes = [
    /^packages\/extensions\/[^/]+\/[^/]+\/specs\/programs$/u,
    /^packages\/test\/specs\/emulator\/extension\/__fixtures__\/[^/]+\/specs\/programs$/u,
];

// invariant: an extension's folder is read from a folder of the repository, where a diff shows what it holds: the real
// path of what the caller names, symlinks followed, is inside the root and is one of the extension homes, so a folder
// written in a temporary place, or one linked to it, is refused.

export function readExtensionFolder(at: string, label: string): Folder {
    const real = realpathSync(at);
    const inside = relative(realpathSync(root), real).split(sep).join('/');
    if (inside.startsWith('..') || inside === '') {
        throw new RefusedError(
            `readExtensionFolder refuses ${real}: it is outside the repository, and an extension's ledgers are files of it, where a diff shows them`,
        );
    }
    if (!homes.some((home) => home.test(inside))) {
        throw new RefusedError(
            `readExtensionFolder refuses ${inside}: an extension's folder is packages/extensions/<domain>/<name>/specs/programs, or the folder of a fixture of the emulator's own tests`,
        );
    }
    return new Made(key, 'extension', read(real), label);
}

// value: the package's data written in memory, for the package's own proofs of its strictness alone: it is reached by a
// relative import from `packages/test/specs/emulator/`, and the package's API does not export it.

export function memoryPackageData(files: Readonly<Record<string, string>>, label: string): Folder {
    return new Made(key, 'package', files, label);
}

export function isPackageData(folder: Folder): boolean {
    return Made.of(folder, 'package');
}

export function requireExtensionFolder(folder: Folder): void {
    if (!Made.of(folder, 'extension')) {
        throw new RefusedError(
            `the folder of an extension, ${folder.path}, was not read by the package: readExtensionFolder reads it from a path, and a literal, a copy or the package's data is refused`,
        );
    }
}
