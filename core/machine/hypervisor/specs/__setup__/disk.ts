import {
    chmodSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    renameSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import type { Files } from '../../../../engine/system/contract/files.ts';
import { realSystem } from '../../../../engine/system/specs/__setup__/installed.ts';

// value: what a name below the root holds, as a proof reads it back: its bytes, its nine bits of mode, and whether it
// is there.
export type Holds = { readonly bytes: Uint8Array; readonly mode: number; readonly there: boolean };

// value: a folder of the proof's own, written by the proof as a fake of files is laid, and reached by the engine
// through its own door: what the engine reads and writes is the real door's.
export class Disk {
    readonly files: Files;
    readonly root: string;

    constructor(root: string, files: Files) {
        this.root = root;
        this.files = files;
    }

    rename(from: string, to: string): void {
        renameSync(join(this.root, from), join(this.root, to));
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

    // value: the folder at the name closed to everyone but its owner, as the engine makes one it places a release in.
    closed(name: string): this {
        chmodSync(join(this.root, name), 0o700);
        return this;
    }

    // value: the names right under the root, sorted.
    names(): readonly string[] {
        return readdirSync(this.root).toSorted();
    }

    // value: the nine bits of the mode of what stands at the name, a folder or a file; zero when nothing does.
    modeOf(name: string): number {
        const at = join(this.root, name);
        return existsSync(at) ? statSync(at).mode % 0o1000 : 0;
    }

    // value: whether anything stands at the name, a file, a folder or a link.
    there(name: string): boolean {
        return existsSync(join(this.root, name));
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

// value: a disk whose root, and the folder of the state its door is opened for, are folders a cell hands the proof.
export async function diskIn(folder: (name: string) => string): Promise<Disk> {
    const scratch = folder('hypervisor-door');
    const told = await realSystem().opened(join(scratch, 'state'), scratch);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    const root = folder('hypervisor-root');
    return new Disk(root, await told.local.files(root));
}
