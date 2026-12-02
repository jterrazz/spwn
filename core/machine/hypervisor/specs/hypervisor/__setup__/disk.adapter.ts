import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { createSystem, realKernel } from '../../../../../engine/system/composition.ts';
import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Installs, Local } from '../../../../../engine/system/contract/local.ts';

// value: the real kernel as the shipped engine composes it, but for the process's end: a proof's process is not ended,
// it throws what its end was asked with.
const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

let opening: Promise<Local> | undefined;
const made: string[] = [];

// value: a folder of the proof's own under the system's temporary folder, by its path after every link.
function scratchFolder(prefix: string): string {
    const folder = mkdtempSync(join(tmpdir(), prefix));
    return realpathSync(folder);
}

// invariant: the door to the files of a folder of the proof is the engine's own, opened once for the process over a
// folder of its own state, under the system's temporary folder, which goes with the process.
async function opened(): Promise<Local> {
    const scratch = scratchFolder('hypervisor-door-');
    made.push(scratch);
    const told = await createSystem(kernel).opened(join(scratch, 'state'), scratch);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return told.local;
}

process.once('exit', () => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: what a name below the root holds, as a proof reads it back: its bytes, its nine bits of mode, and whether it
// is there.
export type Holds = { readonly bytes: Uint8Array; readonly mode: number; readonly there: boolean };

// value: a folder of the proof's own under the system's temporary folder, written by the proof as a fake of files is
// laid, and reached by the engine through its own door: what the engine reads and writes is the real door's.
export class Disk {
    readonly files: Files;
    readonly root: string;

    constructor(root: string, files: Files) {
        this.root = root;
        this.files = files;
    }

    folder(name: string): this {
        mkdirSync(join(this.root, name), { mode: 0o755, recursive: true });
        return this;
    }

    lay(name: string, bytes: string | Uint8Array, mode: number): this {
        mkdirSync(dirname(join(this.root, name)), { mode: 0o755, recursive: true });
        writeFileSync(join(this.root, name), bytes, { mode });
        chmodSync(join(this.root, name), mode);
        return this;
    }

    // value: a link at the name, to the target as it is written.
    link(name: string, target: string): this {
        mkdirSync(dirname(join(this.root, name)), { mode: 0o755, recursive: true });
        symlinkSync(target, join(this.root, name));
        return this;
    }

    holds(name: string): Holds {
        const at = join(this.root, name);
        if (!existsSync(at)) {
            return { bytes: new Uint8Array(), mode: 0, there: false };
        }
        return {
            bytes: new Uint8Array(readFileSync(at)),
            mode: statSync(at).mode % 0o1000,
            there: true,
        };
    }
}

// value: the door of installs of this computer, as the shipped engine reads a program before it runs it.
export function realInstalls(): Installs {
    return createSystem(kernel).installs;
}

// value: a fresh disk, its root a folder nothing else holds.
export async function disk(): Promise<Disk> {
    opening ??= opened();
    const local = await opening;
    const root = scratchFolder('hypervisor-root-');
    made.push(root);
    return new Disk(root, await local.files(root));
}
