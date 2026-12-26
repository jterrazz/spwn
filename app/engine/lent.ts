import { besideOn } from '@spwn/core/kernel/call/beside';
import type { Beside } from '@spwn/core/kernel/call/beside';
import { steppingOn } from '@spwn/core/kernel/call/stepping';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { exclusive, guest, steps, turn, word } from './held.ts';
import type { Given, Key } from './held.ts';

// value: what runs a part of an act while keys of its own are lent to the others, then taken back.
export type Lend = <T>(lent: readonly Key[], part: () => Promise<T>) => Promise<T>;

// value: the act that lends: its name, its input and the keys it holds.
export type Lending = {
    readonly input: Given;
    readonly keys: readonly Key[];
    readonly name: string;
};

// invariant: while the new copy of an image is fetched or built, the image it will replace is lent, so machines are
// still made from it. The update takes it back before it swaps the two. An act that shares the steps lends the turn
// while its guest is started, stopped or runs one of them, and takes it back before it reads or writes what another
// act writes; it keeps its guest throughout. Every other act keeps its keys to its end.
export function lending(context: Context, lend: Lend, { input, keys, name }: Lending): Context {
    if (keys.some((key) => key.name === steps && key.shared)) {
        return steppingOn(context, stepping(lend));
    }
    const image = word(input, 'image');
    if (name !== 'images.update' || image === '') {
        return context;
    }
    const lent = [exclusive(guest(image))];
    return besideOn(context, async (part) => await lend(lent, part));
}

// invariant: the turn is lent once at a time: a step begun while another of the same act runs is part of that loan.
export function stepping(lend: Lend): Beside {
    let lent = false;
    return async (part) => {
        if (lent) {
            return await part();
        }
        lent = true;
        // invariant: the turn is taken back whichever way the step ended, since the act goes on from a step that failed.
        const [ended] = await lend(
            [exclusive(turn)],
            async () => await Promise.allSettled([part()]),
        );
        lent = false;
        if (ended.status === 'rejected') {
            throw ended.reason;
        }
        return ended.value;
    };
}
