import type { FailureError } from '../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import { changed, failed, link, moved, noFolder, respelled } from '../../contract/errors.ts';
import type { Answer, Described, Door, Kernel, Stat } from '../../contract/kernel.ts';
import { clean } from '../domain/name.ts';

// value: one name right under a folder, and whether it is a folder itself, as it is there, no link followed.
export type Listed = { readonly folder: boolean; readonly name: string };

// value: a folder below the root opened under its own folder: the folder that holds it, its name there, the folder
// itself, and what it was when it was seen at its name.
export type Entered = {
    readonly base: string;
    readonly dir: number;
    readonly fd: number;
    readonly stat: Stat;
};

// value: a name at its folder: the folder's descriptor, the name there, and the name as it was said.
export type Spot = { readonly base: string; readonly dir: number; readonly name: string };

// invariant: every name is reached from the root's descriptor, never from a path: the root is opened again from
// itself, then each folder of a name one step at a time with no link followed and without waiting on what is no
// folder, so nothing swapped on the way after it is opened is ever reached.
export class Reach {
    readonly kernel: Kernel;
    readonly door: Door;
    readonly #root: number;

    constructor(kernel: Kernel, door: Door, root: number) {
        this.kernel = kernel;
        this.door = door;
        this.#root = root;
    }

    // value: the flags a folder is opened with: for reading, a folder alone, no link at its end, never waiting.
    get folderFlags(): number {
        const numbers = this.door.constants;
        return numbers.O_RDONLY + numbers.O_DIRECTORY + numbers.O_NOFOLLOW + numbers.O_NONBLOCK;
    }

    // value: the flags a file is opened with to be read: no link at its end, never waiting on a pipe.
    get fileFlags(): number {
        const numbers = this.door.constants;
        return numbers.O_RDONLY + numbers.O_NOFOLLOW + numbers.O_NONBLOCK;
    }

    named(errno: number): string {
        return this.kernel.named(errno);
    }

    failed(name: string, errno: number): FailureError {
        return failed.because(name, this.named(errno));
    }

    sure<Value>(name: string, told: Answer<Value>): Value {
        if ('errno' in told) {
            throw this.failed(name, told.errno);
        }
        return told.value;
    }

    async close(fd: number): Promise<void> {
        await this.door.close(fd);
    }

    // invariant: the root is the folder that was opened, held by its descriptor: what this answers is the root opened
    // again from itself, a descriptor of its own with its own lock and its own place in a listing, which the caller
    // closes.
    async opened(name: string): Promise<number> {
        const told = await this.door.openat(this.#root, '.', this.folderFlags, 0);
        if ('errno' in told) {
            throw moved.because(name, this.named(told.errno));
        }
        return told.value;
    }

    // value: why a name could not be opened, in the words of the door: a link is a link, whatever the system says.
    async refusal(spot: Spot, errno: number, absent: Mode): Promise<FailureError> {
        const numbers = this.door.constants;
        const stat = await this.door.fstatat(spot.dir, spot.base, numbers.AT_SYMLINK_NOFOLLOW);
        if (('value' in stat && stat.value.kind === 'link') || errno === numbers.ELOOP) {
            return link.of(spot.name);
        }
        if (errno === numbers.ENOENT || errno === numbers.ENOTDIR) {
            return absent.of(spot.name);
        }
        return this.failed(spot.name, errno);
    }

    // invariant: a name is reached only by the name it has, whatever case a folder that folds case would answer to.
    async exact(dir: number, base: string, name: string): Promise<boolean> {
        return this.sure(name, await this.door.readdir(dir)).includes(base);
    }

    // value: a folder the disk opened by a name its own folder does not list, refused as not there: with the name listed
    // for the very thing opened, by its device and its number, and with none where nothing listed is it.
    async misnamed(spot: Spot, fd: number, depth: number): Promise<FailureError> {
        const opened = await this.kernel.boot.fstat(fd);
        const names = await this.door.readdir(spot.dir);
        if ('errno' in opened || 'errno' in names) {
            return noFolder.of(spot.name);
        }
        for (const each of names.value) {
            const stat = await this.door.fstatat(
                spot.dir,
                each,
                this.door.constants.AT_SYMLINK_NOFOLLOW,
            );
            if (
                'value' in stat &&
                stat.value.dev === opened.value.dev &&
                stat.value.ino === opened.value.ino
            ) {
                return respelled.because(spot.name, clean(spot.name).with(depth, each).join('/'));
            }
        }
        return noFolder.of(spot.name);
    }

    async fstat(fd: number, name: string): Promise<Described> {
        return this.sure(name, await this.kernel.boot.fstat(fd));
    }

    // invariant: the folder of a name is opened one name at a time from the root, each with no link followed and
    // without waiting on anything that is no folder; the descriptor it answers is the folder itself.
    async folder(name: string): Promise<readonly [number, string]> {
        const parts = clean(name);
        let fd = await this.opened(name);
        for (const [depth, part] of parts.slice(0, -1).entries()) {
            const next = await this.door.openat(fd, part, this.folderFlags, 0);
            if ('errno' in next) {
                const refused = await this.refusal(
                    { base: part, dir: fd, name },
                    next.errno,
                    noFolder,
                );
                await this.close(fd);
                throw refused;
            }
            const named = await this.door.readdir(fd);
            if ('errno' in named || !named.value.includes(part)) {
                const refused =
                    'errno' in named
                        ? this.failed(name, named.errno)
                        : await this.misnamed({ base: part, dir: fd, name }, next.value, depth);
                await this.close(fd);
                await this.close(next.value);
                throw refused;
            }
            await this.close(fd);
            fd = next.value;
        }
        return [fd, parts.at(-1) ?? ''];
    }

    // value: the folder of a name itself, opened below its own folder with no link followed; absent is how a name not
    // there, or no folder, is said.
    async under(name: string, absent: Mode): Promise<number> {
        const [dir, base] = await this.folder(name);
        try {
            const told = await this.door.openat(dir, base, this.folderFlags, 0);
            if ('errno' in told) {
                throw await this.refusal({ base, dir, name }, told.errno, absent);
            }
            if (
                !(await this.exact(dir, base, name).catch(async (error: unknown) => {
                    await this.close(told.value);
                    throw error;
                }))
            ) {
                const refused =
                    absent === noFolder
                        ? await this.misnamed({ base, dir, name }, told.value, -1)
                        : absent.of(name);
                await this.close(told.value);
                throw refused;
            }
            return told.value;
        } finally {
            await this.close(dir);
        }
    }

    // value: a folder named, or the root when it is `.`, as `list` reaches it.
    async listed(folder: string): Promise<number> {
        const fd = await this.opened(folder);
        if (folder === '.') {
            return fd;
        }
        await this.close(fd);
        return await this.under(folder, noFolder);
    }

    // invariant: a folder is opened under its own folder by the name it has, with no link followed and without
    // waiting on what is no folder; what is opened is what was seen at the name, by its device and its number.
    async entered(name: string): Promise<Entered> {
        const [dir, base] = await this.folder(name);
        const fail = async (error: FailureError): Promise<never> => {
            await this.close(dir);
            throw error;
        };
        const numbers = this.door.constants;
        const seen = await this.door.fstatat(dir, base, numbers.AT_SYMLINK_NOFOLLOW);
        if ('errno' in seen) {
            return await fail(
                seen.errno === numbers.ENOENT ? noFolder.of(name) : this.failed(name, seen.errno),
            );
        }
        const stat = seen.value;
        if (stat.kind === 'link') {
            return await fail(link.of(name));
        }
        if (stat.kind !== 'folder') {
            return await fail(noFolder.of(name));
        }
        const named = await this.door.readdir(dir);
        if ('errno' in named || !named.value.includes(base)) {
            return await fail(
                'errno' in named ? this.failed(name, named.errno) : noFolder.of(name),
            );
        }
        const opened = await this.door.openat(dir, base, this.folderFlags, 0);
        if ('errno' in opened) {
            return await fail(await this.refusal({ base, dir, name }, opened.errno, noFolder));
        }
        const now = await this.kernel.boot.fstat(opened.value);
        if ('errno' in now || now.value.dev !== stat.dev || now.value.ino !== stat.ino) {
            await this.close(opened.value);
            return await fail(changed.of(name));
        }
        return { base, dir, fd: opened.value, stat };
    }

    // value: the names under a folder held open, each with whether it is a folder, sorted; a name gone since it was
    // listed is passed over.
    async entries(fd: number, name: string): Promise<readonly Listed[]> {
        const names = this.sure(name, await this.door.readdir(fd)).toSorted();
        const listed: Listed[] = [];
        for (const each of names) {
            const stat = await this.door.fstatat(fd, each, this.door.constants.AT_SYMLINK_NOFOLLOW);
            if ('errno' in stat) {
                if (stat.errno === this.door.constants.ENOENT) {
                    continue;
                }
                throw this.failed(name, stat.errno);
            }
            listed.push({ folder: stat.value.kind === 'folder', name: each });
        }
        return listed;
    }

    // value: eight random bytes as hex, the mark of a name of the brick's own beside another.
    token(): string {
        return [...this.kernel.random(8)]
            .map((byte) => byte.toString(16).padStart(2, '0'))
            .join('');
    }
}
