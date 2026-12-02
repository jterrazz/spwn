import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { seal } from '../../src/data.ts';
import type { Folder } from '../../src/data.ts';

// value: the root of the repository, which the path of a folder handed to the emulator is written from.

const root = join(import.meta.dir, '..', '..', '..');

// invariant: the emulator reads no file of the repository (PLAN-TS amendment 43): a proof's setup reads a folder of
// data here, every file by its path inside it in the order of its bytes, and hands it in as a value. An extension's
// own loader reads its own folder with it, and `defineExtension` seals it.

export function folderAt(at: string): Folder {
    const files: Record<string, string> = {};
    for (const file of [...new Bun.Glob('**').scanSync({ cwd: at, dot: true })].toSorted()) {
        files[file] = readFileSync(join(at, file), 'utf8');
    }
    return Object.freeze({ files: Object.freeze(files), path: relative(root, at) });
}

let read: Folder | undefined;

// invariant: the package's data, which it shares with the Go oracle at `specs/systems/`: the cases of its programs and
// their grounds, what real runs attested of them, and its ledgers; read once, so every machine holds one value of it,
// sealed: a machine takes no other folder for the package's, and a copy of this one is not it.

export function packageData(): Folder {
    read ??= (() => {
        const at = join(root, 'specs', 'systems');
        const { files, path } = folderAt(at);
        return seal(files, path);
    })();
    return read;
}

// value: a folder the package's own tests write in memory, sealed as the loader seals the package's, for the proofs of
// its strictness: a file of `emulate/specs/emulator/` alone names it.

export function inMemory(files: Readonly<Record<string, string>>, path: string): Folder {
    return seal(files, path);
}
