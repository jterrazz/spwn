import { changed, link, noFolder, notAFile, taken, twoNames } from '@spwn/core/engine/system';
import type { Files } from '@spwn/core/engine/system';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held as failureOf } from '@spwn/core/kernel/failure/failure';
import type { Mode } from '@spwn/core/kernel/failure/mode';
import { errExists } from '@spwn/primitives/library';
import type { Laid } from '@spwn/primitives/library';
import { basename, dirname } from 'node:path';

export function is(error: unknown, mode: Mode): boolean {
    return failureOf(error)?.mode.code === mode.code;
}

export const absent = { sum: '', there: false };
export const inTheWay = [changed, link, notAFile, taken, twoNames];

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
        throw inTheWay.some((mode) => is(error, mode)) ? errExists : error;
    }
}
