import type { Context } from '../../../../kernel/confirmation/context.ts';
import { changed, failed, interrupted, noFolder, taken } from '../../contract/errors.ts';
import { removeAt } from './discard.ts';
import type { Reach, Spot } from './reach.ts';
import { beneath, parted, summed, summedAt, survey } from './walk.ts';
import type { Walked } from './walk.ts';

// value: the descriptors of a copy: the folder copied from and the folder it lands in.
type Copy = { readonly landing: number; readonly source: number };

// value: what a move lands: the name it lands at, the folder of its own made beside it, the folder copied from, and the
// nine bits of that folder.
type Plan = {
    readonly from: string;
    readonly mode: number;
    readonly source: number;
    readonly temporary: string;
    readonly to: Spot;
};

// invariant: a file is copied from what it held when it was opened, its bytes summed as they are read, and the copy is
// read back from the disk and held to that sum; a folder is made with the bits it had.
async function copied(
    reach: Reach,
    copy: Copy,
    walked: Walked,
    from: string,
): Promise<string | undefined> {
    const { landing, source } = copy;
    const said = `${from}/${walked.name}`;
    const [parent, base] = parted(walked.name);
    const into =
        parent === '.'
            ? { value: landing }
            : await beneath(reach, landing, parent, reach.folderFlags);
    if ('errno' in into) {
        throw reach.failed(said, into.errno);
    }
    try {
        if (walked.folder) {
            reach.sure(said, await reach.door.mkdirat(into.value, base, 0o700));
            reach.sure(said, await reach.door.fchmodat(into.value, base, walked.mode));
            return undefined;
        }
        return await copiedFile(reach, { landing: into.value, source }, walked, said);
    } finally {
        if (into.value !== landing) {
            await reach.close(into.value);
        }
    }
}

async function copiedFile(reach: Reach, copy: Copy, walked: Walked, said: string): Promise<string> {
    const { landing: into, source } = copy;
    const numbers = reach.door.constants;
    const opened = await beneath(reach, source, walked.name, reach.fileFlags);
    if ('errno' in opened) {
        throw changed.because(said, reach.named(opened.errno));
    }
    const [, base] = parted(walked.name);
    let sum: string;
    try {
        const stat = await reach.kernel.boot.fstat(opened.value);
        if ('errno' in stat || stat.value.kind !== 'file' || stat.value.nlink > 1) {
            throw changed.of(said);
        }
        const flags = numbers.O_WRONLY + numbers.O_CREAT + numbers.O_EXCL + numbers.O_NOFOLLOW;
        const out = reach.sure(said, await reach.door.openat(into, base, flags, 0o600));
        try {
            sum = await summed(reach, opened.value, said, out);
            reach.sure(said, await reach.kernel.boot.fchmod(out, walked.mode));
            reach.sure(said, await reach.kernel.boot.fsync(out));
        } finally {
            await reach.close(out);
        }
    } finally {
        await reach.close(opened.value);
    }
    if ((await summedAt(reach, into, base)) !== sum) {
        throw failed.because(said, 'the copy does not read back as its source');
    }
    return sum;
}

// invariant: a file of the source goes only when the sum of what landed is known and its bytes still sum to it; one
// that cannot be read, or whose copy has no sum, stays.
async function unchanged(
    reach: Reach,
    spot: Spot,
    sums: ReadonlyMap<string, string>,
): Promise<boolean> {
    const copy = sums.get(spot.name);
    if (copy === undefined || (await summedAt(reach, spot.dir, spot.base)) !== copy) {
        return false;
    }
    return !('errno' in (await reach.door.unlinkat(spot.dir, spot.base, 0)));
}

// invariant: the source goes once its copy landed, whatever the context says since, deepest first: a file only while
// its bytes still sum to what landed, a folder only once empty. What stays is answered by name.
export async function released(
    reach: Reach,
    source: number,
    walked: readonly Walked[],
    sums: ReadonlyMap<string, string>,
): Promise<readonly string[]> {
    const numbers = reach.door.constants;
    const kept: string[] = [];
    for (const each of walked.toReversed()) {
        const [parent, base] = parted(each.name);
        const dir =
            parent === '.'
                ? { value: source }
                : await beneath(reach, source, parent, reach.folderFlags);
        if ('errno' in dir) {
            kept.push(each.name);
            continue;
        }
        if (each.folder) {
            const gone = await reach.door.unlinkat(dir.value, base, numbers.AT_REMOVEDIR);
            if (
                'errno' in gone &&
                gone.errno !== numbers.ENOTEMPTY &&
                gone.errno !== numbers.EEXIST
            ) {
                kept.push(each.name);
            }
        } else if (!(await unchanged(reach, { base, dir: dir.value, name: each.name }, sums))) {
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

async function landed(
    reach: Reach,
    context: Context,
    plan: Plan,
    walked: readonly Walked[],
): Promise<ReadonlyMap<string, string>> {
    const { from, source } = plan;
    const landing = reach.sure(
        from,
        await reach.door.openat(plan.to.dir, plan.temporary, reach.folderFlags, 0),
    );
    const sums = new Map<string, string>();
    try {
        for (const each of walked) {
            stopped(context, from);
            const sum = await copied(reach, { landing, source }, each, from);
            if (sum !== undefined) {
                sums.set(each.name, sum);
            }
        }
        reach.sure(from, await reach.kernel.boot.fchmod(landing, plan.mode));
    } finally {
        await reach.close(landing);
    }
    stopped(context, from);
    return sums;
}

// invariant: the copy lands at its name in one rename that never replaces anything; a copy that did not land is taken
// away whole.
async function placed(
    reach: Reach,
    context: Context,
    plan: Plan,
    walked: readonly Walked[],
): Promise<ReadonlyMap<string, string>> {
    const { base, dir, name } = plan.to;
    try {
        const sums = await landed(reach, context, plan, walked);
        const renamed = await reach.door.renameat(
            dir,
            plan.temporary,
            base,
            reach.door.constants.RENAME_EXCLUSIVE,
        );
        if ('errno' in renamed) {
            const numbers = reach.door.constants;
            throw renamed.errno === numbers.EEXIST || renamed.errno === numbers.ENOTEMPTY
                ? taken.of(name)
                : reach.failed(name, renamed.errno);
        }
        return sums;
    } catch (error) {
        await removeAt(reach, dir, plan.temporary);
        throw error;
    }
}

// invariant: the folder a move takes is opened with no link followed, and only by the name it has, never by another
// case or form of it a folder that folds them would answer to.
async function sourceOf(reach: Reach, spot: Spot): Promise<number> {
    const opened = await reach.door.openat(spot.dir, spot.base, reach.folderFlags, 0);
    if ('errno' in opened) {
        throw await reach.refusal(spot, opened.errno, noFolder);
    }
    try {
        if (!(await reach.exact(spot.dir, spot.base, spot.name))) {
            throw noFolder.of(spot.name);
        }
    } catch (error) {
        await reach.close(opened.value);
        throw error;
    }
    return opened.value;
}

// invariant: no file is lost. Every file under `from` is copied to a folder of its own beside `to`, read back and held
// to the sum of the bytes read from `from`, then landed at `to` in one rename that never replaces anything; until then
// `from` is whole, an interruption included. Only then is `from` removed, each file only while its bytes still sum to
// what landed: one changed since is kept, and named.
export async function moved(
    reach: Reach,
    context: Context,
    from: string,
    to: string,
): Promise<void> {
    const numbers = reach.door.constants;
    const [sourceDir, sourceBase] = await reach.folder(from);
    try {
        const source = await sourceOf(reach, { base: sourceBase, dir: sourceDir, name: from });
        try {
            const stat = await reach.fstat(source, from);
            const walked = await survey(reach, source, { device: stat.dev, name: from, path: '.' });
            const [dir, base] = await reach.folder(to);
            try {
                const there = await reach.door.fstatat(dir, base, numbers.AT_SYMLINK_NOFOLLOW);
                if (!('errno' in there) || there.errno !== numbers.ENOENT) {
                    throw taken.of(to);
                }
                const temporary = `.${base}.spwn-${reach.token()}`;
                reach.sure(to, await reach.door.mkdirat(dir, temporary, 0o700));
                const plan = {
                    from,
                    mode: stat.mode % 0o1000,
                    source,
                    temporary,
                    to: { base, dir, name: to },
                };
                const sums = await placed(reach, context, plan, walked);
                await reach.kernel.boot.fsync(dir);
                const kept = await released(reach, source, walked, sums);
                if (kept.length > 0) {
                    throw changed.of(
                        `${from}: ${kept.join(', ')} changed during the move, and stayed`,
                    );
                }
                reach.sure(
                    from,
                    await reach.door.unlinkat(sourceDir, sourceBase, numbers.AT_REMOVEDIR),
                );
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
