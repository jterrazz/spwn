import type { Context } from '../../../../kernel/confirmation/context.ts';
import {
    apart,
    changed,
    elsewhere,
    link,
    noFile,
    notAFile,
    notOwner,
} from '../../contract/errors.ts';
import type { Bounds, Files as Door, Put, Read, Seen } from '../../contract/files.ts';
import type { Kernel, Door as Verbs } from '../../contract/kernel.ts';
import type { Identity } from '../../contract/local.ts';
import { clean, kept } from '../domain/name.ts';
import { discarded } from './discard.ts';
import { fileIdentity, folderIdentity, holdFile } from './identity.ts';
import { moved } from './move.ts';
import { digestFile, held, land, ownFolder, readFile, still } from './named.ts';
import { Reach } from './reach.ts';
import type { Spot } from './reach.ts';
import { tightened } from './tighten.ts';
import { unpacked } from './unpack.ts';

// invariant: a name traded is there by the name it has, a file or a folder of the owner's, and no link.
async function traded(reach: Reach, spot: Spot): Promise<void> {
    const numbers = reach.door.constants;
    const { base, dir, name } = spot;
    const stat = await reach.door.fstatat(dir, base, numbers.AT_SYMLINK_NOFOLLOW);
    if ('errno' in stat) {
        throw stat.errno === numbers.ENOENT ? noFile.of(name) : reach.failed(name, stat.errno);
    }
    if (stat.value.kind === 'link') {
        throw link.of(name);
    }
    if (stat.value.kind !== 'file' && stat.value.kind !== 'folder') {
        throw notAFile.of(name);
    }
    if (stat.value.uid !== reach.kernel.self.uid) {
        throw notOwner.of(name);
    }
    if (!(await reach.exact(dir, base, name))) {
        throw noFile.of(name);
    }
}

// value: the files below one folder of this computer, its root, resolved once when it is opened, a root that is a
// link holding the folder it names, and held open from then on: every name is reached from that descriptor, never from
// a path.
export class Files implements Door {
    readonly #reach: Reach;

    constructor(kernel: Kernel, door: Verbs, root: number) {
        this.#reach = new Reach(kernel, door, root);
    }

    readonly digest = async (_context: Context, name: string, most: number): Promise<string> =>
        await digestFile(this.#reach, name, most);

    async read(_context: Context, name: string, most: number): Promise<Read> {
        return await readFile(this.#reach, name, most);
    }

    async write(context: Context, name: string, put: Put): Promise<void> {
        const reach = this.#reach;
        await held(reach, context, { name, seen: put.seen }, async (spot, found) => {
            const { base, dir } = spot;
            const temporary = await land(
                reach,
                spot,
                put.data,
                kept(found.stat?.mode ?? 0, found.there, put.mode),
            );
            const numbers = reach.door.constants;
            try {
                await still(reach, spot, found);
            } catch (error) {
                await reach.door.unlinkat(dir, temporary, 0);
                throw error;
            }
            const renamed = await reach.door.renameat(
                dir,
                temporary,
                base,
                found.there ? 0 : numbers.RENAME_EXCLUSIVE,
            );
            if ('errno' in renamed) {
                await reach.door.unlinkat(dir, temporary, 0);
                throw renamed.errno === numbers.EEXIST
                    ? changed.of(name)
                    : reach.failed(name, renamed.errno);
            }
            await reach.kernel.boot.fsync(dir);
        });
    }

    async remove(context: Context, name: string, seen: Seen): Promise<void> {
        const reach = this.#reach;
        await held(reach, context, { name, seen }, async (spot, found) => {
            if (!found.there) {
                throw noFile.of(name);
            }
            await still(reach, spot, found);
            reach.sure(name, await reach.door.unlinkat(spot.dir, spot.base, 0));
        });
    }

    // invariant: a folder is listed from the descriptor it was opened at, one name at a time from the root with no
    // link followed, so what is listed is the folder that was reached.
    async list(_context: Context, folder: string): Promise<readonly string[]> {
        const fd = await this.#reach.listed(folder);
        try {
            return this.#reach.sure(folder, await this.#reach.door.readdir(fd)).toSorted();
        } finally {
            await this.#reach.close(fd);
        }
    }

    nonce(): Uint8Array {
        return this.#reach.kernel.random(32);
    }
    async fileIdentity(_context: Context, name: string): Promise<Identity> {
        return await fileIdentity(this.#reach, name);
    }

    async holdFile(_context: Context, root: string, name: string) {
        return await holdFile(this.#reach, root, name);
    }

    async identity(_context: Context, folder: string): Promise<Identity> {
        return await folderIdentity(this.#reach, folder);
    }

    async make(_context: Context, folder: string): Promise<void> {
        await this.#made(folder, 0o755);
    }

    async private(_context: Context, folder: string): Promise<void> {
        await this.#made(folder, 0o700);
    }

    async unpack(
        _context: Context,
        archive: Uint8Array,
        into: string,
        bounds: Bounds,
    ): Promise<void> {
        await unpacked(this.#reach, archive, into, bounds);
    }

    async tighten(_context: Context, name: string): Promise<void> {
        await tightened(this.#reach, name);
    }

    async erase(context: Context, folder: string): Promise<void> {
        await this.discard(context, folder);
    }

    async move(context: Context, from: string, to: string): Promise<void> {
        await moved(this.#reach, context, from, to);
    }

    async discard(context: Context, folder: string): Promise<void> {
        await discarded(this.#reach, context, folder);
    }

    // invariant: the two names are judged by their letters, then reached from one folder opened with no link followed;
    // each must be there by the name it has, a file or a folder of the owner's and no link, in a folder of the owner's
    // closed to others, and the system trades them in one rename.
    async exchange(_context: Context, one: string, other: string): Promise<void> {
        const reach = this.#reach;
        const [dir, base] = await reach.folder(one);
        try {
            const parts = clean(other);
            const ones = clean(one);
            if (
                parts.length !== ones.length ||
                parts.slice(0, -1).some((part, at) => part !== ones[at])
            ) {
                throw apart.of(`${one} and ${other}`);
            }
            ownFolder(reach, await reach.fstat(dir, one), one);
            const numbers = reach.door.constants;
            await traded(reach, { base, dir, name: one });
            await traded(reach, { base: parts.at(-1) ?? '', dir, name: other });
            reach.sure(
                one,
                await reach.door.renameat(dir, base, parts.at(-1) ?? '', numbers.RENAME_SWAP),
            );
            await reach.kernel.boot.fsync(dir);
        } finally {
            await reach.close(dir);
        }
    }

    async unlink(_context: Context, name: string, target: string): Promise<void> {
        const reach = this.#reach;
        const numbers = reach.door.constants;
        const [dir, base] = await reach.folder(name);
        try {
            const stat = await reach.door.fstatat(dir, base, numbers.AT_SYMLINK_NOFOLLOW);
            if ('errno' in stat) {
                throw stat.errno === numbers.ENOENT
                    ? noFile.of(name)
                    : reach.failed(name, stat.errno);
            }
            if (stat.value.kind !== 'link') {
                throw elsewhere.of(name);
            }
            if (stat.value.uid !== reach.kernel.self.uid) {
                throw notOwner.of(name);
            }
            if (reach.sure(name, await reach.door.readlinkat(dir, base)) !== target) {
                throw elsewhere.of(name);
            }
            reach.sure(name, await reach.door.unlinkat(dir, base, 0));
            await reach.kernel.boot.fsync(dir);
        } finally {
            await reach.close(dir);
        }
    }

    // invariant: a name is under one of the folders when the deepest folder of its way that is there, opened one name
    // at a time with no link followed, or any folder above it up to the system's root, is one of them, each known by
    // its device and its number, never by its name. Nothing is written to answer.
    async under(_context: Context, name: string, folders: readonly string[]): Promise<boolean> {
        const reach = this.#reach;
        const numbers = reach.door.constants;
        const parts = clean(name);
        let at = await reach.opened(name);
        try {
            const known = new Set<string>();
            for (const folder of folders) {
                const named = clean(folder);
                const stat = await reach.door.fstatat(at, named.join('/'), 0);
                if ('errno' in stat) {
                    if (stat.errno !== numbers.ENOENT && stat.errno !== numbers.ENOTDIR) {
                        throw reach.failed(folder, stat.errno);
                    }
                } else if (stat.value.kind === 'folder') {
                    known.add(`${String(stat.value.dev)}:${String(stat.value.ino)}`);
                }
            }
            for (const part of parts) {
                const next = await reach.door.openat(at, part, reach.folderFlags, 0);
                if ('errno' in next) {
                    break;
                }
                await reach.close(at);
                at = next.value;
            }
            for (let was = ''; ;) {
                const stat = await reach.fstat(at, name);
                const is = `${String(stat.dev)}:${String(stat.ino)}`;
                if (known.has(is)) {
                    return true;
                }
                if (is === was) {
                    return false;
                }
                const up = reach.sure(
                    name,
                    await reach.door.openat(at, '..', numbers.O_RDONLY + numbers.O_DIRECTORY, 0),
                );
                await reach.close(at);
                [at, was] = [up, is];
            }
        } finally {
            await reach.close(at);
        }
    }

    // invariant: each folder on the way is made, or opened when it is there, from the folder before it, with no link
    // followed; a name there that is no folder is refused, and a folder made is the owner's and closed to others.
    async #made(folder: string, mode: number): Promise<void> {
        const reach = this.#reach;
        const numbers = reach.door.constants;
        const parts = clean(folder);
        let fd = await reach.opened(folder);
        try {
            for (const part of parts) {
                const made = await reach.door.mkdirat(fd, part, mode);
                const next =
                    'errno' in made && made.errno !== numbers.EEXIST
                        ? made
                        : await reach.door.openat(fd, part, reach.folderFlags, 0);
                if ('errno' in next) {
                    throw await reach.refusal(
                        { base: part, dir: fd, name: folder },
                        next.errno,
                        notAFile,
                    );
                }
                await reach.close(fd);
                fd = next.value;
            }
        } finally {
            await reach.close(fd);
        }
    }
}
