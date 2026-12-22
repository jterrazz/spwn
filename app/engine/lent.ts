import { besideOn } from '@spwn/core/kernel/call/beside';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { exclusive, guest, word } from './held.ts';
import type { Given, Key } from './held.ts';

// value: what runs a part of an act while keys of its own are lent to the others, then taken back.
export type Lend = <T>(lent: readonly Key[], part: () => Promise<T>) => Promise<T>;

// invariant: while the new copy of an image is fetched or built, the image it will replace is lent, so machines are
// still made from it. The update takes it back before it swaps the two. Every other act keeps its keys to its end.
export function lending(context: Context, lend: Lend, name: string, input: Given): Context {
    const image = word(input, 'image');
    if (name !== 'images.update' || image === '') {
        return context;
    }
    const lent = [exclusive(guest(image))];
    return besideOn(context, async (part) => await lend(lent, part));
}
