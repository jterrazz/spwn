import type { Image } from '../../../application/fleet/model.ts';
import { UNSERVED } from '../../../application/fleet/read.ts';
import { everyOf, isObject, textOf } from './fleet/asked.ts';

// value: the words an image's state on this Mac is said in, as `images.list` says them.
const STATES = ['absent', 'fetching', 'here', 'interrupted', 'older'] as const;

// value: a name of an image as the window says one: a single word of at most 128 characters, with no space.
const NAME = /^\S{1,128}$/u;

// invariant: whatever stands in `unproved` is a doubt: a word this window does not know never hides one.
function imageIn(value: unknown): Image | undefined {
    const name = textOf(value, 'name');
    const system = textOf(value, 'system');
    const state = STATES.find((known) => known === textOf(value, 'state'));
    if (
        typeof name !== 'string' ||
        !NAME.test(name) ||
        typeof system !== 'string' ||
        state === undefined
    ) {
        return undefined;
    }
    const repair = textOf(value, 'repair');
    return {
        ...(repair === undefined ? {} : { repair }),
        ...(isObject(value) && value.unproved !== undefined ? { unproved: true } : {}),
        name,
        state,
        system,
        size: UNSERVED,
        usedBy: UNSERVED,
    };
}

// invariant: one unreadable image makes the whole list unreadable.
export function imagesIn(answer: unknown): readonly Image[] | undefined {
    return isObject(answer) ? everyOf(answer.images, imageIn) : undefined;
}
