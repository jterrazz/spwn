import { changed, noFile, notOwner, twoNames } from '../../contract/errors.ts';
import type { HeldFile } from '../../contract/files.ts';
import type { FolderIdentity, Identity } from '../../contract/local.ts';
import { openedFile } from './named.ts';
import type { Reach } from './reach.ts';

export function same(left: Identity, right: Identity): boolean {
    return left.dev === right.dev && left.ino === right.ino;
}

export async function folderIdentity(reach: Reach, folder: string): Promise<FolderIdentity> {
    const fd = await reach.listed(folder);
    try {
        const { born, dev, ino } = await reach.fstat(fd, folder);
        return { born, dev, ino };
    } finally {
        await reach.close(fd);
    }
}

export async function folderMode(reach: Reach, folder: string): Promise<number> {
    const fd = await reach.listed(folder);
    try {
        const { mode } = await reach.fstat(fd, folder);
        return mode % 0o1000;
    } finally {
        await reach.close(fd);
    }
}

// invariant: the absolute path is used only for comparison. All file access stays under the held root.
async function rooted(reach: Reach, root: string): Promise<boolean> {
    if (!root.startsWith('/') || root.includes('\u0000')) {
        return false;
    }
    const held = await folderIdentity(reach, '.');
    const live = await reach.kernel.boot.stat(root);
    if (!('value' in live)) {
        throw changed.of(root);
    }
    return live.value.kind === 'folder' && same(held, live.value);
}

export async function opened(reach: Reach, name: string) {
    const [dir, base] = await reach.folder(name);
    try {
        const file = await openedFile(reach, dir, base, name);
        if (!file) {
            throw noFile.of(name);
        }
        try {
            const { nlink, uid } = file.stat;
            if (nlink !== 1) {
                throw twoNames.of(name);
            }
            if (uid !== reach.kernel.self.uid) {
                throw notOwner.of(name);
            }
            return { dir, file };
        } catch (error) {
            await reach.close(file.fd);
            throw error;
        }
    } catch (error) {
        await reach.close(dir);
        throw error;
    }
}

type Pair = Awaited<ReturnType<typeof opened>>;

export async function close(reach: Reach, pair: Pair): Promise<void> {
    try {
        await reach.close(pair.file.fd);
    } finally {
        await reach.close(pair.dir);
    }
}

// invariant: identify an owned regular file through the confined descriptor without reading its contents.
export async function fileIdentity(reach: Reach, name: string): Promise<Identity> {
    const pair = await opened(reach, name);
    try {
        const { dev, ino } = pair.file.stat;
        return { dev, ino };
    } finally {
        await close(reach, pair);
    }
}

// value: when anything of a file last changed, its text, its name or its rights, which the kernel alone writes.
export async function fileAltered(reach: Reach, name: string): Promise<bigint | undefined> {
    const pair = await opened(reach, name);
    try {
        return pair.file.stat.wrote?.file;
    } finally {
        await close(reach, pair);
    }
}

// value: zero is the kernel's word for a disk that keeps no birth.
export async function fileBorn(reach: Reach, name: string): Promise<bigint | undefined> {
    const pair = await opened(reach, name);
    try {
        const { born } = pair.file.stat;
        return born > 0n ? born : undefined;
    } finally {
        await close(reach, pair);
    }
}

// invariant: a file with holes takes less than its length; none is said where the system counts no block.
export async function fileTakes(reach: Reach, name: string): Promise<number | undefined> {
    const pair = await opened(reach, name);
    try {
        return pair.file.stat.takes;
    } finally {
        await close(reach, pair);
    }
}

// invariant: a stamp can trigger another read. It never authorizes an operation on the file. An unchanged one says who
// locks the file is who did, which is what a list of the machines that run reads.
export async function fileStamp(reach: Reach, name: string): Promise<string> {
    const pair = await opened(reach, name);
    try {
        const { dir, file } = pair;
        const parent = await reach.fstat(dir, name);
        const lock = await reach.door.writer?.(file.fd);
        const writer = lock === undefined ? undefined : reach.sure(name, lock);
        return JSON.stringify([String(file.stat.ino), file.stat.mtime, parent.mtime, writer]);
    } finally {
        await close(reach, pair);
    }
}

// invariant: the descriptors prevent reuse of either number for as long as a caller can act on it.
export async function holdFile(reach: Reach, root: string, name: string): Promise<HeldFile> {
    if (!(await rooted(reach, root))) {
        throw changed.of(root);
    }
    const held = await opened(reach, name);
    let released = false;
    return {
        matches: async () => {
            if (released) {
                return false;
            }
            const live = await opened(reach, name);
            try {
                const parent = await reach.fstat(held.dir, name);
                const file = await reach.fstat(held.file.fd, name);
                return (
                    same(file, live.file.stat) &&
                    same(parent, await reach.fstat(live.dir, name)) &&
                    (await rooted(reach, root)) &&
                    !released
                );
            } finally {
                await close(reach, live);
            }
        },
        release: async () => {
            if (!released) {
                released = true;
                await close(reach, held);
            }
        },
    };
}
