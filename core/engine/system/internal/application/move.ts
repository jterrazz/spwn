import { createHash } from 'node:crypto';

import type { Context } from '../../../../kernel/confirmation/context.ts';
import { changed, failed, interrupted, link, noFolder, notAFile, otherDisk, taken, twoNames } from '../../contract/errors.ts';
import type { Answer } from '../../contract/kernel.ts';
import { removeAt } from './discard.ts';
import { readAll, writeAll } from './named.ts';
import type { Reach } from './reach.ts';

// value: one name under a folder a move walked: its path from that folder, whether it is a folder, and its nine bits
// of permission.
type Walked = { readonly folder: boolean; readonly mode: number; readonly name: string };

function join(one: string, other: string): string {
    return one === '.' ? other : `${one}/${other}`;
}

function parted(name: string): readonly [string, string] {
    const cut = name.lastIndexOf('/');
    return cut === -1 ? ['.', name] : [name.slice(0, cut), name.slice(cut + 1)];
}

// invariant: every name under a folder, each folder before what it holds, is read with no link followed; a folder on
// another disk is refused, and so is a link, a file of a second name, or anything no plain file or folder.
async function survey(reach: Reach, fd: number, under: string, device: bigint, name: string): Promise<readonly Walked[]> {
    const names = reach.sure(name, await reach.door.readdir(fd)).toSorted();
    const found: Walked[] = [];
    for (const child of names) {
        const at = join(under, child);
        const said = `${name}/${at}`;
        const stat = reach.sure(said, await reach.door.fstatat(fd, child, reach.door.constants.AT_SYMLINK_NOFOLLOW));
        const mode = stat.mode % 0o1000;
        if (stat.kind === 'folder') {
            if (stat.dev !== device) {
                throw otherDisk.of(said);
            }
            const next = await reach.door.openat(fd, child, reach.folderFlags, 0);
            if ('errno' in next) {
                throw await reach.refusal(fd, child, said, next.errno, noFolder);
            }
            found.push({ folder: true, mode, name: at });
            try {
                found.push(...(await survey(reach, next.value, at, device, name)));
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
async function under(reach: Reach, fd: number, name: string, flags: number): Promise<Answer<number>> {
    let at = reach.sure(name, await reach.door.dup(fd));
    const parts = name.split('/');
    for (const [index, part] of parts.entries()) {
        const next = await reach.door.openat(at, part, index === parts.length - 1 ? flags : reach.folderFlags, 0);
        await reach.close(at);
        if ('errno' in next) {
            return next;
        }
        at = next.value;
    }
    return { value: at };
}

async function summedAt(reach: Reach, dir: number, name: string): Promise<string | undefined> {
    const opened = await under(reach, dir, name, reach.fileFlags);
    if ('errno' in opened) {
        return undefined;
    }
    try {
        return createHash('sha256').update(await readAll(reach, opened.value, Number.MAX_SAFE_INTEGER, name)).digest('hex');
    } catch {
        return undefined;
    } finally {
        await reach.close(opened.value);
    }
}

// invariant: a file is copied from what it held when it was opened, its bytes summed as they are read, and the copy is
// read back from the disk and held to that sum; a folder is made with the bits it had.
async function copied(reach: Reach, source: number, landing: number, walked: Walked, from: string): Promise<string | undefined> {
    const said = `${from}/${walked.name}`;
    const [parent, base] = parted(walked.name);
    const into = parent === '.' ? { value: landing } : await under(reach, landing, parent, reach.folderFlags);
    if ('errno' in into) {
        throw reach.failed(said, into.errno);
    }
    try {
        if (walked.folder) {
            reach.sure(said, await reach.door.mkdirat(into.value, base, 0o700));
            reach.sure(said, await reach.door.fchmodat(into.value, base, walked.mode));
            return undefined;
        }
        return await copiedFile(reach, source, into.value, walked, said);
    } finally {
        if (into.value !== landing) {
            await reach.close(into.value);
        }
    }
}

async function copiedFile(reach: Reach, source: number, into: number, walked: Walked, said: string): Promise<string> {
    const numbers = reach.door.constants;
    const opened = await under(reach, source, walked.name, reach.fileFlags);
    if ('errno' in opened) {
        throw changed.because(said, reach.named(opened.errno));
    }
    let data: Uint8Array;
    try {
        const stat = await reach.kernel.boot.fstat(opened.value);
        if ('errno' in stat || stat.value.kind !== 'file' || stat.value.nlink > 1) {
            throw changed.of(said);
        }
        data = await readAll(reach, opened.value, Number.MAX_SAFE_INTEGER, said);
    } finally {
        await reach.close(opened.value);
    }
    const [, base] = parted(walked.name);
    const flags = numbers.O_WRONLY + numbers.O_CREAT + numbers.O_EXCL + numbers.O_NOFOLLOW;
    const out = reach.sure(said, await reach.door.openat(into, base, flags, 0o600));
    try {
        await writeAll(reach, out, data, said);
        reach.sure(said, await reach.kernel.boot.fchmod(out, walked.mode));
        reach.sure(said, await reach.kernel.boot.fsync(out));
    } finally {
        await reach.close(out);
    }
    const sum = createHash('sha256').update(data).digest('hex');
    if ((await summedAt(reach, into, base)) !== sum) {
        throw failed.because(said, 'the copy does not read back as its source');
    }
    return sum;
}

// invariant: the source goes once its copy landed, whatever the context says since, deepest first: a file only while
// its bytes still sum to what landed, a folder only once empty. What stays is answered by name.
async function released(reach: Reach, source: number, walked: readonly Walked[], sums: ReadonlyMap<string, string>): Promise<readonly string[]> {
    const numbers = reach.door.constants;
    const kept: string[] = [];
    for (const each of walked.toReversed()) {
        const [parent, base] = parted(each.name);
        const dir = parent === '.' ? { value: source } : await under(reach, source, parent, reach.folderFlags);
        if ('errno' in dir) {
            kept.push(each.name);
            continue;
        }
        if (each.folder) {
            const gone = await reach.door.unlinkat(dir.value, base, numbers.AT_REMOVEDIR);
            if ('errno' in gone && gone.errno !== numbers.ENOTEMPTY && gone.errno !== numbers.EEXIST) {
                kept.push(each.name);
            }
        } else if (
            (await summedAt(reach, dir.value, base)) !== sums.get(each.name) ||
            'errno' in (await reach.door.unlinkat(dir.value, base, 0))
        ) {
            kept.push(each.name);
        }
        if (dir.value !== source) {
            await reach.close(dir.value);
        }
    }
    return kept.toReversed();
}

function stopped(context: Context, from: string): void {
    if (context.signal.aborted) {
        throw interrupted.because(from, 'the context is done');
    }
}

async function landed(reach: Reach, context: Context, at: { readonly dir: number; readonly source: number; readonly temporary: string }, walked: readonly Walked[], from: string, mode: number): Promise<ReadonlyMap<string, string>> {
    const landing = reach.sure(from, await reach.door.openat(at.dir, at.temporary, reach.folderFlags, 0));
    const sums = new Map<string, string>();
    try {
        for (const each of walked) {
            stopped(context, from);
            const sum = await copied(reach, at.source, landing, each, from);
            if (sum !== undefined) {
                sums.set(each.name, sum);
            }
        }
        reach.sure(from, await reach.kernel.boot.fchmod(landing, mode));
    } finally {
        await reach.close(landing);
    }
    stopped(context, from);
    return sums;
}

// invariant: no file is lost. Every file under `from` is copied to a folder of its own beside `to`, read back and held
// to the sum of the bytes read from `from`, then landed at `to` in one rename that never replaces anything; until then
// `from` is whole, an interruption included. Only then is `from` removed, each file only while its bytes still sum to
// what landed: one changed since is kept, and named.
export async function moved(reach: Reach, context: Context, from: string, to: string): Promise<void> {
    const numbers = reach.door.constants;
    const [sourceDir, sourceBase] = await reach.folder(from);
    try {
        const opened = await reach.door.openat(sourceDir, sourceBase, reach.folderFlags, 0);
        if ('errno' in opened) {
            throw await reach.refusal(sourceDir, sourceBase, from, opened.errno, noFolder);
        }
        const source = opened.value;
        try {
            const stat = await reach.fstat(source, from);
            const walked = await survey(reach, source, '.', stat.dev, from);
            const [dir, base] = await reach.folder(to);
            try {
                const there = await reach.door.fstatat(dir, base, numbers.AT_SYMLINK_NOFOLLOW);
                if (!('errno' in there) || there.errno !== numbers.ENOENT) {
                    throw taken.of(to);
                }
                const temporary = `.${base}.spwn-${reach.token()}`;
                reach.sure(to, await reach.door.mkdirat(dir, temporary, 0o700));
                let sums: ReadonlyMap<string, string>;
                try {
                    sums = await landed(reach, context, { dir, source, temporary }, walked, from, stat.mode % 0o1000);
                    const renamed = await reach.door.renameat(dir, temporary, base, numbers.RENAME_EXCLUSIVE);
                    if ('errno' in renamed) {
                        throw renamed.errno === numbers.EEXIST || renamed.errno === numbers.ENOTEMPTY
                            ? taken.of(to)
                            : reach.failed(to, renamed.errno);
                    }
                } catch (error) {
                    await removeAt(reach, dir, temporary);
                    throw error;
                }
                await reach.kernel.boot.fsync(dir);
                const kept = await released(reach, source, walked, sums);
                if (kept.length > 0) {
                    throw changed.of(`${from}: ${kept.join(', ')} changed during the move, and stayed`);
                }
                reach.sure(from, await reach.door.unlinkat(sourceDir, sourceBase, numbers.AT_REMOVEDIR));
                await reach.kernel.boot.fsync(sourceDir);
            } finally {
                await reach.close(dir);
            }
        } finally {
            await reach.close(source);
        }
    } finally {
        await reach.close(sourceDir);
    }
}
