import { changed, noFile } from '@spwn/core/engine/system';
import type { Files } from '@spwn/core/engine/system';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { errMeanwhile } from '@spwn/primitives/library';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';

import { absent, is } from './laying.ts';

// value: a text that takes the place of another: what it says, and what the file must still say.
export type Text = { readonly data: Uint8Array; readonly was: Uint8Array };

// value: the longest file read back: none of the Library is as long.
const most = 16 * 1024 * 1024;

function same(one: Uint8Array, other: Uint8Array): boolean {
    return Buffer.compare(one, other) === 0;
}

function gone(error: unknown): unknown {
    return is(error, noFile) ? errMeanwhile : error;
}

async function removed(
    context: Context,
    files: Files,
    {
        name,
        read,
    }: { readonly name: string; readonly read: Pick<Awaited<ReturnType<Files['read']>>, 'seen'> },
): Promise<boolean> {
    try {
        await files.remove(context, name, read.seen);
        return true;
    } catch (error) {
        if (is(error, changed)) {
            return false;
        }
        throw error;
    }
}

// invariant: the two names trade their files in one step, so a crash leaves at the name the old text or the new one,
// whole, and what was there is read after the trade: when somebody wrote it meanwhile, it goes back to its name and
// nothing of ours stays. Should they have written once more by then, their last text is the one left at the name and the
// one before it is kept beside, hidden, since nobody here may throw it away. A disk that cannot trade two names refuses,
// and nothing is written another way.
export async function swapped(
    context: Context,
    files: Files,
    { data, name, was }: Text & { readonly name: string },
): Promise<void> {
    const aside = join(dirname(name), `.spwn-${randomUUID()}`);
    const read = await files.read(context, name, most).catch((error: unknown) => {
        throw gone(error);
    });
    if (!same(read.bytes, was)) {
        throw errMeanwhile;
    }
    await files.write(context, aside, { data, mode: read.mode, seen: absent });
    try {
        await files.exchange(context, name, aside);
    } catch (error) {
        const ours = await files.read(context, aside, most);
        await files.remove(context, aside, ours.seen);
        throw gone(error);
    }
    const out = await files.read(context, aside, most);
    if (same(out.bytes, was) && (await removed(context, files, { name: aside, read: out }))) {
        return;
    }
    await files.exchange(context, name, aside);
    const back = await files.read(context, aside, most);
    if (!same(back.bytes, data) || !(await removed(context, files, { name: aside, read: back }))) {
        await files.exchange(context, name, aside);
    }
    throw errMeanwhile;
}
