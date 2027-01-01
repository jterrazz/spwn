import { changed, noFile } from '@spwn/core/engine/system';
import type { Files } from '@spwn/core/engine/system';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { errMeanwhile, ForeignError } from '@spwn/primitives/library';
import { dirname, join } from 'node:path';

import { crossed, most, same } from './crossed.ts';
import type { Crossing } from './crossed.ts';
import { is } from './laying.ts';
import { besideName, swept, twinned, unmarked } from './twin.ts';

// value: a text that takes the place of another: what it says, and what the file must still say.
export type Text = { readonly data: Uint8Array; readonly was: Uint8Array };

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

// value: before the trade, what stands beside is ours and goes, when anything is there. What goes wrong here hides no refusal.
async function cleared(context: Context, files: Files, aside: string): Promise<void> {
    try {
        const ours = await files.read(context, aside, most);
        await files.remove(context, aside, ours.seen);
    } catch {
        // value: it stays beside, and a change made an hour later removes it.
    }
}

type Aside = { readonly aside: string };

// value: whether what the trade put beside is the old text, unchanged to the end, and is gone. What fails on the way
// leaves it unknown, which is no.
async function isDone(
    context: Context,
    files: Files,
    { aside, carried, was }: Aside & Pick<Text, 'was'> & { readonly carried: readonly string[] },
): Promise<boolean> {
    try {
        const out = await files.read(context, aside, most);
        return (
            same(out.bytes, was) &&
            (await unmarked(context, files, { at: aside, was: carried })) &&
            (await removed(context, files, { name: aside, read: out }))
        );
    } catch {
        return false;
    }
}

type Whose = 'ours' | 'theirs' | 'unread';

// value: whose text stands beside. Ours goes; when it cannot, it stays and a later change removes it. One written as it
// goes is theirs.
async function whose(
    context: Context,
    files: Files,
    { aside, data }: Aside & Pick<Text, 'data'>,
): Promise<Whose> {
    try {
        const read = await files.read(context, aside, most);
        if (!same(read.bytes, data)) {
            return 'theirs';
        }
        const isGone = await removed(context, files, { name: aside, read }).catch(() => true);
        return isGone ? 'ours' : 'theirs';
    } catch {
        return 'unread';
    }
}

// value: why a trade failed, none when it did not.
async function tradeFailed(
    context: Context,
    files: Files,
    { aside, name }: Aside & { readonly name: string },
): Promise<Error | undefined> {
    try {
        await files.exchange(context, name, aside);
        return undefined;
    } catch (error) {
        return error instanceof Error ? error : new Error(String(error));
    }
}

// invariant: the old text goes back to its name, and nothing of ours stays. Should somebody have written the file once
// more by then, their last text takes the name again. No text that is not ours is thrown away: one that stays beside
// takes a name a person sees, and the refusal says it.
async function undone(context: Context, files: Files, one: Crossing): Promise<unknown> {
    const failed = await tradeFailed(context, files, one);
    const left = await whose(context, files, one);
    if (left === 'ours') {
        return errMeanwhile;
    }
    if (left === 'theirs' && failed === undefined) {
        await tradeFailed(context, files, one);
    }
    return await crossed(context, files, one);
}

// invariant: the two names trade their files in one step, so a crash leaves at the name the old text or the new one,
// whole, and what was there is read after the trade: when somebody wrote it meanwhile, or it cannot be read, the change
// is undone. A trade said to have failed is believed only when our text is still beside. What the file carries is
// compared after the trade too, so rights changed up to then are seen and kept; rights changed just before it are lost
// when a save just after it puts another file at the name. A disk that cannot trade two names refuses, and nothing is
// written another way. The new file carries all the old one did, or nothing is traded.
export async function swapped(
    context: Context,
    files: Files,
    { data, name, was }: Text & { readonly name: string },
): Promise<void> {
    const aside = join(dirname(name), besideName(data));
    const one = { aside, data, name, was };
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
    } catch (error) {
        await cleared(context, files, aside);
        throw error instanceof ForeignError ? error : untraded(error);
    }
    const failed = await tradeFailed(context, files, one);
    const left = failed === undefined ? undefined : await whose(context, files, one);
    if (left === 'ours') {
        throw untraded(failed);
    }
    if (left === 'unread') {
        throw await crossed(context, files, one);
    }
    if (left === undefined && (await isDone(context, files, { aside, carried, was }))) {
        return;
    }
    throw await undone(context, files, one);
}
