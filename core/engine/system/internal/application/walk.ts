import { createHash } from 'node:crypto';

import { link, noFolder, notAFile, otherDisk, twoNames } from '../../contract/errors.ts';
import type { Answer } from '../../contract/kernel.ts';
import { chunk } from './chunks.ts';
import { writeAll } from './named.ts';
import type { Reach } from './reach.ts';

// value: one name under a folder a move walked: its path from that folder, whether it is a folder, and its nine bits
// of permission.
export type Walked = { readonly folder: boolean; readonly mode: number; readonly name: string };

// value: a walk of the folder a move takes: the name it was said by, the device it is on, and the path walked so far.
export type Walk = { readonly device: bigint; readonly name: string; readonly path: string };

function join(one: string, other: string): string {
    return one === '.' ? other : `${one}/${other}`;
}

export function parted(name: string): readonly [string, string] {
    const cut = name.lastIndexOf('/');
    return cut === -1 ? ['.', name] : [name.slice(0, cut), name.slice(cut + 1)];
}

// invariant: every name under a folder, each folder before what it holds, is read with no link followed; a folder on
// another disk is refused, and so is a link, a file of a second name, or anything no plain file or folder.
export async function survey(reach: Reach, fd: number, walk: Walk): Promise<readonly Walked[]> {
    const { device, name } = walk;
    const names = reach.sure(name, await reach.door.readdir(fd)).toSorted();
    const found: Walked[] = [];
    for (const child of names) {
        const at = join(walk.path, child);
        const said = `${name}/${at}`;
        const stat = reach.sure(
            said,
            await reach.door.fstatat(fd, child, reach.door.constants.AT_SYMLINK_NOFOLLOW),
        );
        const mode = stat.mode % 0o1000;
        if (stat.kind === 'folder') {
            if (stat.dev !== device) {
                throw otherDisk.of(said);
            }
            const next = await reach.door.openat(fd, child, reach.folderFlags, 0);
            if ('errno' in next) {
                throw await reach.refusal(
                    { base: child, dir: fd, name: said },
                    next.errno,
                    noFolder,
                );
            }
            found.push({ folder: true, mode, name: at });
            try {
                found.push(...(await survey(reach, next.value, { device, name, path: at })));
            } finally {
                await reach.close(next.value);
            }
        } else if (stat.kind === 'file') {
            if (stat.nlink > 1) {
                throw twoNames.of(said);
            }
            found.push({ folder: false, mode, name: at });
        } else {
            throw stat.kind === 'link' ? link.of(said) : notAFile.of(said);
        }
    }
    return found;
}

// invariant: a name under a folder held open is reached one folder at a time, none of them a link, so what was
// swapped on the way since the folder was walked is never reached.
export async function beneath(
    reach: Reach,
    fd: number,
    name: string,
    flags: number,
): Promise<Answer<number>> {
    let at = reach.sure(name, await reach.door.dup(fd));
    const parts = name.split('/');
    for (const [index, part] of parts.entries()) {
        const next = await reach.door.openat(
            at,
            part,
            index === parts.length - 1 ? flags : reach.folderFlags,
            0,
        );
        await reach.close(at);
        if ('errno' in next) {
            return next;
        }
        at = next.value;
    }
    return { value: at };
}

// invariant: a descriptor is read from where its last read left to its end one chunk at a time, each chunk summed
// and, when a file to copy into is given, written there at the same place before the next is read: every chunk is
// read into one buffer, so no more than one chunk is held, whatever the file's length.
export async function summed(
    reach: Reach,
    fd: number,
    name: string,
    into?: number,
): Promise<string> {
    const sum = createHash('sha256');
    const one = new Uint8Array(chunk);
    for (let at = 0; ;) {
        const bytes = reach.sure(name, await reach.kernel.boot.read(fd, chunk, one));
        if (bytes.length === 0) {
            return sum.digest('hex');
        }
        sum.update(bytes);
        if (into !== undefined) {
            await writeAll(reach, into, bytes, { at, name });
        }
        at += bytes.length;
    }
}

export async function summedAt(
    reach: Reach,
    dir: number,
    name: string,
): Promise<string | undefined> {
    const opened = await beneath(reach, dir, name, reach.fileFlags);
    if ('errno' in opened) {
        return undefined;
    }
    try {
        return await summed(reach, opened.value, name);
    } catch {
        return undefined;
    } finally {
        await reach.close(opened.value);
    }
}
