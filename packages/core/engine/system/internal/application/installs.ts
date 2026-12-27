import type { Context } from '../../../../kernel/confirmation/context.ts';
import { failed, notAFile, outside } from '../../contract/errors.ts';
import type { Answer, Described, Kernel } from '../../contract/kernel.ts';
import type { Installed, Owner, Installs as Reads } from '../../contract/local.ts';

// value: the most bytes of a program the door reads to say what kind of file it is.
const head = 4;

// value: a path from the root that names each of its folders once: no empty name, no `.`, no `..`, no `/` at its end.
function clean(path: string): boolean {
    return (
        path === '/' ||
        (path.startsWith('/') &&
            path
                .slice(1)
                .split('/')
                .every((name) => name !== '' && name !== '.' && name !== '..'))
    );
}

function folderOf(path: string): string {
    return path.slice(0, path.lastIndexOf('/')) || '/';
}

// value: the programs installed on a computer, read over the kernel it is handed and never run.
export class Installs implements Reads {
    readonly #kernel: Kernel;

    constructor(kernel: Kernel) {
        this.#kernel = kernel;
    }

    // invariant: what is said of the program is read from the one file opened, after its links were followed, with no
    // link followed at its last name and without waiting on a pipe, so its owner, its mode and its first bytes are those
    // of the same file; nothing at the path, or a link that leads nowhere, is not there; every descriptor opened is
    // closed before it answers.
    async installed(_context: Context, path: string): Promise<Installed | undefined> {
        if (!clean(path)) {
            throw outside.of(path);
        }
        const resolved = await this.#kernel.boot.realpath(path);
        if ('errno' in resolved) {
            this.#absent(path, resolved.errno);
            return undefined;
        }
        const opened = await this.#kernel.boot.openFile(resolved.value);
        if ('errno' in opened) {
            this.#absent(path, opened.errno);
            return undefined;
        }
        try {
            const file = this.#sure(path, await this.#kernel.boot.fstat(opened.value));
            if (file.kind !== 'file') {
                throw notAFile.of(path);
            }
            const first = await this.#head(path, opened.value);
            const folder = await this.#folder(path, folderOf(resolved.value));
            return {
                file: { dev: file.dev, ino: file.ino },
                folder: { dev: folder.dev, ino: folder.ino },
                folderOwner: this.#owned(folder.uid),
                folderPermissions: folder.mode % 0o1000,
                head: first,
                owner: this.#owned(file.uid),
                path: resolved.value,
                permissions: file.mode % 0o1000,
                ...(file.wrote === undefined ? {} : { state: { ...file.wrote, size: file.size } }),
            };
        } finally {
            await this.#kernel.boot.close(opened.value);
        }
    }

    // invariant: only a path nothing is at is not there; every other refusal is the computer failing to answer.
    #absent(path: string, errno: number): void {
        if (this.#kernel.named(errno) !== 'ENOENT') {
            throw failed.because(path, this.#kernel.named(errno));
        }
    }

    #sure<Value>(path: string, told: Answer<Value>): Value {
        if ('errno' in told) {
            throw failed.because(path, this.#kernel.named(told.errno));
        }
        return told.value;
    }

    // value: the first bytes of the file, at most `head`, read until there are that many or the file ends.
    async #head(path: string, fd: number): Promise<Uint8Array> {
        const first = new Uint8Array(head);
        let kept = 0;
        while (kept < head) {
            const chunk = this.#sure(path, await this.#kernel.boot.read(fd, head - kept));
            if (chunk.length === 0) {
                break;
            }
            first.set(chunk, kept);
            kept += chunk.length;
        }
        return first.slice(0, kept);
    }

    // value: what the folder is, read from the folder opened, no link followed at its last name.
    async #folder(path: string, folder: string): Promise<Described> {
        const fd = this.#sure(path, await this.#kernel.boot.openFolder(folder));
        try {
            return this.#sure(path, await this.#kernel.boot.fstat(fd));
        } finally {
            await this.#kernel.boot.close(fd);
        }
    }

    // value: who owns a file or a folder, by its user id.
    #owned(uid: number): Owner {
        if (uid === 0) {
            return 'root';
        }
        return uid === this.#kernel.self.uid ? 'self' : 'other';
    }
}
