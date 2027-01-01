import { noFile } from '@spwn/core/engine/system';
import type { Files } from '@spwn/core/engine/system';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { ForeignError } from '@spwn/primitives/library';
import { basename } from 'node:path';

import { absent, is } from './laying.ts';

// value: the longest file read back: none of the Library is as long.
export const most = 16 * 1024 * 1024;

export function same(one: Uint8Array, other: Uint8Array): boolean {
    return Buffer.compare(one, other) === 0;
}

// value: two texts a change left, the name it was made at, the hidden one beside it, and what each text was.
export type Crossing = {
    readonly aside: string;
    readonly data: Uint8Array;
    readonly name: string;
    readonly was: Uint8Array;
};

// value: whether nothing is written at the name, which then goes: no text is lost with it.
async function emptied(context: Context, files: Files, name: string): Promise<boolean> {
    try {
        const { bytes, seen } = await files.read(context, name, most);
        if (bytes.length > 0) {
            return false;
        }
        await files.remove(context, name, seen);
        return true;
    } catch {
        return false;
    }
}

// invariant: the hidden text takes a name a person sees beside the file, which no change ever removes, by a trade with
// an empty file, so nothing of it is read or copied and nothing is written over. A disk that refuses leaves it hidden.
// value: the name it has.
async function shown(
    context: Context,
    files: Files,
    { aside, name }: Pick<Crossing, 'aside' | 'name'>,
): Promise<string> {
    const seen = `${name}.kept-${crypto.randomUUID().slice(0, 8)}.txt`;
    try {
        await files.write(context, seen, { data: new Uint8Array(), mode: 0o600, seen: absent });
        await files.exchange(context, seen, aside);
    } catch {
        if (!(await emptied(context, files, aside))) {
            await emptied(context, files, seen);
            return aside;
        }
        return seen;
    }
    await emptied(context, files, aside);
    return seen;
}

// value: what a name holds, as it is read now.
async function holding(
    context: Context,
    files: Files,
    { at, data, was }: Pick<Crossing, 'data' | 'was'> & { readonly at: string },
): Promise<string> {
    try {
        const { bytes } = await files.read(context, at, most);
        if (same(bytes, data)) {
            return 'holds the change';
        }
        return same(bytes, was) ? 'holds the text before it' : 'holds a text saved meanwhile';
    } catch (error) {
        return is(error, noFile) ? 'is no longer there' : 'cannot be read now';
    }
}

// invariant: a change that leaves two texts says what each name holds, as read once all is done, and never guesses it.
export async function crossed(
    context: Context,
    files: Files,
    { aside, data, name, was }: Crossing,
): Promise<ForeignError> {
    const beside = await shown(context, files, { aside, name });
    const at = await holding(context, files, { at: name, data, was });
    const other = await holding(context, files, { at: beside, data, was });
    const hidden = beside === aside ? ' hidden' : '';
    return new ForeignError(
        `${basename(name)} ${at}, and the${hidden} file beside it, ${basename(beside)}, ${other}`,
        'crossed',
    );
}
