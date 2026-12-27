import type { Context } from '../../../../kernel/confirmation/context.ts';
import { changed, failed, notOwner, otherDisk } from '../../contract/errors.ts';
import type { Answer } from '../../contract/kernel.ts';
import type { FolderIdentity } from '../../contract/local.ts';
import { same } from './identity.ts';
import { hold, ownFolder } from './named.ts';
import type { Reach } from './reach.ts';

// invariant: everything under a folder held open is the owner's and on the folder's own file system, walked with no
// link followed, before anything of it goes.
async function judged(reach: Reach, fd: number, device: bigint, name: string): Promise<void> {
    for (const each of await reach.entries(fd, name)) {
        const said = `${name}/${each.name}`;
        const stat = reach.sure(
            name,
            await reach.door.fstatat(fd, each.name, reach.door.constants.AT_SYMLINK_NOFOLLOW),
        );
        if (stat.uid !== reach.kernel.self.uid) {
            throw notOwner.of(said);
        }
        if (stat.dev !== device) {
            throw otherDisk.of(said);
        }
        if (!each.folder) {
            continue;
        }
        const child = reach.sure(
            said,
            await reach.door.openat(fd, each.name, reach.folderFlags, 0),
        );
        try {
            await judged(reach, child, device, said);
        } finally {
            await reach.close(child);
        }
    }
}

// invariant: a disk mounted since the folder was judged is never entered.
async function sameDisk(reach: Reach, fd: number, device: bigint, name: string): Promise<void> {
    const { dev } = await reach.fstat(fd, name);
    if (dev !== device) {
        throw otherDisk.of(name);
    }
}

// invariant: a folder held open is emptied through its descriptor: a folder under it is opened with no link followed
// and emptied in turn, anything else, a link included, is unlinked and never followed. The first refusal is answered.
// With `opening`, each folder, judged its owner's, is first given its owner's rights through its descriptor.
async function emptied(
    reach: Reach,
    fd: number,
    within: { readonly device: bigint; readonly opening: boolean },
    name: string,
): Promise<Answer<undefined>> {
    const numbers = reach.door.constants;
    if (within.opening) {
        const opened = await reach.kernel.boot.fchmod(fd, 0o700);
        if ('errno' in opened) {
            return opened;
        }
    }
    for (const each of await reach.entries(fd, name)) {
        if (!each.folder) {
            const gone = await reach.door.unlinkat(fd, each.name, 0);
            if ('errno' in gone) {
                return gone;
            }
            continue;
        }
        const child = await reach.door.openat(fd, each.name, reach.folderFlags, 0);
        if ('errno' in child) {
            return child;
        }
        const said = `${name}/${each.name}`;
        try {
            await sameDisk(reach, child.value, within.device, said);
            const inner = await emptied(reach, child.value, within, said);
            if ('errno' in inner) {
                return inner;
            }
        } finally {
            await reach.close(child.value);
        }
        const gone = await reach.door.unlinkat(fd, each.name, numbers.AT_REMOVEDIR);
        if ('errno' in gone) {
            return gone;
        }
    }
    return { value: undefined };
}

// invariant: a folder the brick made is taken away from the folder held open, name by name, and no link is followed:
// a name that is not a folder is unlinked, never walked into.
export async function removeAt(reach: Reach, dir: number, name: string): Promise<void> {
    const numbers = reach.door.constants;
    const opened = await reach.door.openat(
        dir,
        name,
        numbers.O_RDONLY + numbers.O_DIRECTORY + numbers.O_NOFOLLOW,
        0,
    );
    if ('errno' in opened) {
        await reach.door.unlinkat(dir, name, 0);
        return;
    }
    try {
        for (const each of await reach.entries(opened.value, name)) {
            await (each.folder
                ? removeAt(reach, opened.value, each.name)
                : reach.door.unlinkat(opened.value, each.name, 0));
        }
    } finally {
        await reach.close(opened.value);
    }
    await reach.door.unlinkat(dir, name, numbers.AT_REMOVEDIR);
}

// value: a name a discard already gave to what it could not empty.
const aside = /^\..+\.spwn-[\da-f]{16}$/u;

// value: the name a folder is emptied under, once it is known to hold that folder still: its own when an earlier discard
// gave it, else a new one it is renamed to; one that holds another folder is named back.
async function setAside(
    reach: Reach,
    of: {
        readonly base: string;
        readonly dir: number;
        readonly folder: string;
        readonly stat: Parameters<typeof same>[1];
    },
): Promise<string> {
    const { base, dir, folder, stat } = of;
    const numbers = reach.door.constants;
    const kept = aside.test(base);
    const away = kept ? base : `.${base}.spwn-${reach.token()}`;
    if (!kept) {
        const renamed = await reach.door.renameat(dir, base, away, numbers.RENAME_EXCLUSIVE);
        if ('errno' in renamed) {
            throw changed.because(folder, reach.named(renamed.errno));
        }
    }
    const moved = await reach.door.fstatat(dir, away, numbers.AT_SYMLINK_NOFOLLOW);
    if ('errno' in moved || !same(moved.value, stat)) {
        if (!kept) {
            await reach.door.renameat(dir, away, base, numbers.RENAME_EXCLUSIVE);
        }
        throw changed.of(folder);
    }
    return away;
}

// invariant: a folder goes in two steps once judged whole: it is renamed away under its own folder, which frees its
// name at once, then emptied through the descriptor that was judged, so nothing swapped in at its name is reached.
// invariant: What an earlier discard left has no name to free, so it is emptied under the one it has, never a longer one.
// invariant: With an identity, the folder held open is of that one, or nothing goes.
export async function discarded(
    reach: Reach,
    context: Context,
    folder: string,
    how: { readonly identity?: FolderIdentity | undefined; readonly opening?: boolean } = {},
): Promise<void> {
    const { identity, opening = false } = how;
    const { base, dir, fd, stat } = await reach.entered(folder);
    const numbers = reach.door.constants;
    try {
        const { born } = await reach.fstat(fd, folder);
        if (identity !== undefined && !(same(identity, stat) && identity.born === born)) {
            throw changed.of(folder);
        }
        const parent = await reach.fstat(dir, folder);
        if (stat.uid !== reach.kernel.self.uid) {
            throw notOwner.of(folder);
        }
        ownFolder(reach, parent, folder);
        await judged(reach, fd, stat.dev, folder);
        await hold(reach, context, dir, folder);
        try {
            const away = await setAside(reach, { base, dir, folder, stat });
            try {
                const empty = await emptied(reach, fd, { device: stat.dev, opening }, folder);
                if ('errno' in empty) {
                    throw reach.failed(folder, empty.errno);
                }
                reach.sure(folder, await reach.door.unlinkat(dir, away, numbers.AT_REMOVEDIR));
            } catch (error) {
                const now = `${folder.slice(0, folder.lastIndexOf('/') + 1)}${away}`;
                throw failed.because(
                    `${folder}: what is left of it is ${now}; remove it by hand once nothing holds it`,
                    error,
                );
            }
            await reach.kernel.boot.fsync(dir);
        } finally {
            await reach.door.flock(dir, numbers.LOCK_UN);
        }
    } finally {
        await reach.close(fd);
        await reach.close(dir);
    }
}
