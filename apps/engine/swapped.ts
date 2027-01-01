import { changed, noFile } from '@spwn/core/engine/system';
import type { Files } from '@spwn/core/engine/system';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { errMeanwhile, ForeignError } from '@spwn/primitives/library';
import { dirname, join } from 'node:path';

import { is } from './laying.ts';
import { besideName, swept, twinned, unmarked } from './twin.ts';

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

// value: why two names were not traded, in words when the disk is what cannot.
function untraded(error: unknown): unknown {
    const says = error instanceof Error ? error.message : '';
    return /not supported|ENOTSUP|EINVAL/u.test(says)
        ? new ForeignError('its disk cannot trade two names in one step', 'disk')
        : gone(error);
}

// value: what is ours at the name beside goes, when anything is there. What goes wrong here hides no refusal.
async function cleared(context: Context, files: Files, aside: string): Promise<void> {
    try {
        const ours = await files.read(context, aside, most);
        await files.remove(context, aside, ours.seen);
    } catch {
        // value: it stays beside, and a change made an hour later removes it.
    }
}

// invariant: the two names trade their files in one step, so a crash leaves at the name the old text or the new one,
// whole, and what was there is read after the trade: when somebody wrote it meanwhile, it goes back to its name and
// nothing of ours stays. Should they have written once more by then, their last text is the one left at the name and the
// one before it is kept beside, hidden, since nobody here may throw it away. What the file carries is compared the same
// way, so rights somebody changed meanwhile are never lost in silence. A disk that cannot trade two names refuses,
// and nothing is written another way. The new file carries all the old one did, or nothing is traded.
export async function swapped(
    context: Context,
    files: Files,
    { data, name, was }: Text & { readonly name: string },
): Promise<void> {
    const aside = join(dirname(name), besideName());
    const read = await files.read(context, name, most).catch((error: unknown) => {
        throw gone(error);
    });
    if (!same(read.bytes, was)) {
        throw errMeanwhile;
    }
    await swept(context, files, dirname(name));
    let carried: readonly string[] = [];
    try {
        carried = await twinned(context, files, { aside, data, name });
        const made = await files.read(context, aside, most);
        if (!same(made.bytes, data)) {
            throw new ForeignError('the new text was not written whole', 'kept');
        }
        await files.exchange(context, name, aside);
    } catch (error) {
        await cleared(context, files, aside);
        throw error instanceof ForeignError ? error : untraded(error);
    }
    const out = await files.read(context, aside, most);
    const isSame =
        same(out.bytes, was) && (await unmarked(context, files, { at: aside, was: carried }));
    if (isSame && (await removed(context, files, { name: aside, read: out }))) {
        return;
    }
    await files.exchange(context, name, aside);
    const back = await files.read(context, aside, most);
    if (!same(back.bytes, data) || !(await removed(context, files, { name: aside, read: back }))) {
        await files.exchange(context, name, aside);
    }
    throw errMeanwhile;
}
