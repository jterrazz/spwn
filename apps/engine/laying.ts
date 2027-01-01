import { changed, link, noFolder, notAFile, taken, twoNames } from '@spwn/core/engine/system';
import type { Files } from '@spwn/core/engine/system';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held as failureOf } from '@spwn/core/kernel/failure/failure';
import type { Mode } from '@spwn/core/kernel/failure/mode';
import { errExists, errNoFolder, ForeignError } from '@spwn/primitives/library';
import type { Laid } from '@spwn/primitives/library';
import { basename, dirname } from 'node:path';

export function is(error: unknown, mode: Mode): boolean {
    return failureOf(error)?.mode.code === mode.code;
}

export const absent = { sum: '', there: false };
const inTheWay = [changed, link, notAFile, taken, twoNames];

// value: the words of the system for a disk with no room left, and for a folder nobody may write in.
const full = /\b(?:ENOSPC|EDQUOT|EFBIG)\b/u;
const closed = /\b(?:EACCES|EPERM|EROFS)\b/u;

// value: the words of the system for a path that leads to no folder; any other word is of one that may stand.
const GONE: ReadonlySet<string> = new Set(['ENOENT', 'ENOTDIR']);

// invariant: a folder is gone by the system's own word alone, and any other cause is kept.
export const goneOr = (error: unknown): unknown =>
    is(error, noFolder) && GONE.has(failureOf(error)?.said() ?? '') ? errNoFolder : error;

// value: why a new file was not made: another holds its name, or what its folder or its disk is.
function unmade(error: unknown): unknown {
    if (inTheWay.some((mode) => is(error, mode))) {
        return errExists;
    }
    const why = error instanceof Error ? error.message : String(error);
    if (full.test(why)) {
        return new ForeignError('the disk is full', 'full');
    }
    return closed.test(why) ? new ForeignError(why, 'locked') : goneOr(error);
}

// invariant: a file, or an entry of several, is made whole or refused by what stands in its way.
export async function placing(making: () => Promise<unknown>): Promise<void> {
    try {
        await making();
    } catch (error) {
        throw unmade(error);
    }
}

// value: the folder an entry is made in before it takes its place, which no source reads since its name starts at a dot.
const staged = '.library-copy';

async function cleared(context: Context, files: Files, folder: string): Promise<void> {
    try {
        await files.discard(context, folder);
    } catch (error) {
        if (!is(error, noFolder)) {
            throw error;
        }
    }
}

const none: readonly string[] = [];

async function there(context: Context, files: Files, name: string): Promise<boolean> {
    const parent = dirname(name);
    const names = await files.list(context, parent).catch((error: unknown) => {
        if (is(error, noFolder)) {
            return none;
        }
        throw error;
    });
    return names.includes(basename(name));
}

// invariant: every file is written aside, then the folder takes its name in one step that never replaces, then the file
// beside it is made. A failure takes back the folder this call placed and what it wrote aside, and nothing else.
export async function laid(context: Context, files: Files, entry: Laid): Promise<void> {
    const { beside, folder } = entry;
    const names = [folder, ...(beside === undefined ? [] : [beside.name])];
    for (const name of names) {
        if (await there(context, files, name)) {
            throw errExists;
        }
    }
    await files.make(context, dirname(folder));
    let placed = false;
    try {
        if (entry.files.size > 0) {
            await cleared(context, files, staged);
            for (const [name, data] of entry.files) {
                const at = `${staged}/${name}`;
                await files.make(context, dirname(at));
                await files.write(context, at, { data, mode: 0o644, seen: absent });
            }
            await files.move(context, staged, folder);
            placed = true;
        }
        if (beside !== undefined) {
            await files.write(context, beside.name, {
                data: beside.data,
                mode: 0o644,
                seen: absent,
            });
        }
    } catch (error) {
        await cleared(context, files, staged);
        if (placed) {
            await cleared(context, files, folder);
        }
        throw error;
    }
}
