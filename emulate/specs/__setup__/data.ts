import type { Folder } from '@spwn/emulate';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

// value: the root of the repository, which the path of a folder handed to the emulator is written from.

const root = join(import.meta.dir, '..', '..', '..');

// invariant: the emulator reads no file of the repository (PLAN-TS amendment 43): a proof's setup reads a folder of
// data here, every file by its path inside it in the order of its bytes, and hands it in as a value.

export function folderAt(at: string): Folder {
    const files: Record<string, string> = {};
    for (const file of [...new Bun.Glob('**').scanSync({ cwd: at, dot: true })].toSorted()) {
        files[file] = readFileSync(join(at, file), 'utf8');
    }
    return Object.freeze({ files: Object.freeze(files), path: relative(root, at) });
}

let read: Folder | undefined;

// value: the package's data, which it shares with the Go oracle at `specs/systems/`: the cases of its programs and
// their grounds, what real runs attested of them, and its ledgers; read once, so every machine holds one value of it.

export function packageData(): Folder {
    read ??= folderAt(join(root, 'specs', 'systems'));
    return read;
}
