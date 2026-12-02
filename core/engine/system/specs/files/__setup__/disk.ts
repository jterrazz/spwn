import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { createSystem } from '../../../composition.ts';
import type { Files } from '../../../contract/files.ts';
import type { Local } from '../../../contract/local.ts';
import type { Ground } from '../../../internal/infrastructure/local/__tests__/__setup__/kernels.ts';

export {
    kernels,
    settled,
    strangers,
} from '../../../internal/infrastructure/local/__tests__/__setup__/kernels.ts';
export type { Ground } from '../../../internal/infrastructure/local/__tests__/__setup__/kernels.ts';

export const context = background();

// value: what a name holds, as a suite reads it back: its bytes as text, its twelve bits of mode, the setuid, setgid
// and sticky bits included so a suite sees one a write or an unpack would have let through, whether it is a plain
// file, whether it is a folder.
export type Holds = {
    readonly data: string;
    readonly file: boolean;
    readonly folder: boolean;
    readonly mode: number;
};

// value: a folder of the kernel's world as a suite's ground: what a suite lays is laid there by the kernel's own verbs,
// and read back by the same names, the root being `.`.
export class Disk {
    readonly ground: Ground;
    readonly root: string;

    constructor(ground: Ground, root: string) {
        this.ground = ground;
        this.root = root;
    }

    at(name: string): string {
        return name === '.' ? this.root : `${this.root}/${name}`;
    }

    async folder(name: string): Promise<void> {
        let at = this.root;
        for (const part of name.split('/')) {
            at = `${at}/${part}`;
            if ((await this.ground.stat(at)) === undefined) {
                await this.ground.mkdir(at, 0o755);
            }
        }
    }

    async lay(name: string, data: string, mode: number): Promise<void> {
        const cut = name.lastIndexOf('/');
        if (cut !== -1) {
            await this.folder(name.slice(0, cut));
        }
        await this.ground.write(this.at(name), data, mode);
        await this.ground.chmod(this.at(name), mode);
    }

    async holds(name: string): Promise<Holds> {
        const stat = await this.ground.stat(this.at(name));
        if (stat === undefined) {
            return { data: '', file: false, folder: false, mode: 0 };
        }
        const file = stat.kind === 'file';
        return {
            data: file ? new TextDecoder().decode(await this.ground.read(this.at(name))) : '',
            file,
            folder: stat.kind === 'folder',
            mode: stat.mode % 0o1_0000,
        };
    }

    async dataOf(name: string): Promise<string> {
        const now = await this.holds(name);
        return now.data;
    }

    async fileAt(name: string): Promise<boolean> {
        const now = await this.holds(name);
        return now.file;
    }

    async folderAt(name: string): Promise<boolean> {
        const now = await this.holds(name);
        return now.folder;
    }

    async modeOf(name: string): Promise<number> {
        const now = await this.holds(name);
        return now.mode;
    }

    async names(folder: string): Promise<readonly string[]> {
        const stat = await this.ground.stat(this.at(folder));
        return stat?.kind === 'folder' ? await this.ground.list(this.at(folder)) : [];
    }
}

// value: the files below a root, as the engine reaches them: the system composed over the ground's kernel, opened for
// a state folder of the ground's own, and its door to the files of that root.
export async function filesOf(ground: Ground, root: string): Promise<Files> {
    const local = await localOf(ground);
    return await local.files(root);
}

// value: the system composed over the ground's kernel, opened for a state folder of the ground's own.
export async function localOf(ground: Ground): Promise<Local> {
    const state = await ground.folder('state-');
    const home = state.slice(0, state.lastIndexOf('/'));
    const told = await createSystem(ground.kernel).opened(state, home);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return told.local;
}

// value: a fresh root of the ground, its files, and the disk it is read back by.
export async function fresh(ground: Ground, prefix = 'root-'): Promise<readonly [Files, Disk]> {
    const root = await ground.folder(prefix);
    return [await filesOf(ground, root), new Disk(ground, root)];
}

// value: the code of the failure an act threw, `none` when it threw none.
export async function code(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return held(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return 'none';
}

export function bytes(words: string): Uint8Array {
    return new TextEncoder().encode(words);
}

export function text(read: Uint8Array): string {
    return new TextDecoder().decode(read);
}

// value: what a file reads as, as text, at most so many bytes of it.
export async function textOf(files: Files, name: string, most: number): Promise<string> {
    const read = await files.read(context, name, most);
    return text(read.bytes);
}
