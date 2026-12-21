import type { Pending } from '../../../application/fleet/read.ts';
import type { Image, ImagesRead } from '../../../application/gateway/engine.ts';
import { whenAvailable } from './fleet/asked.ts';
import type { Link, Told } from './watched.ts';

// value: the words an image's state on this Mac is said in, as `images.list` says them.
const STATES = ['absent', 'fetching', 'here', 'older'] as const;

// value: a name of an image as the window says one: a single word of at most 128 characters, with no space.
const NAME = /^\S{1,128}$/u;

function fieldOf(value: unknown, key: string): unknown {
    return typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;
}

function imageIn(value: unknown): Image | undefined {
    const name = fieldOf(value, 'name');
    const system = fieldOf(value, 'system');
    const state = STATES.find((known) => known === fieldOf(value, 'state'));
    if (
        typeof name !== 'string' ||
        !NAME.test(name) ||
        typeof system !== 'string' ||
        state === undefined
    ) {
        return undefined;
    }
    return { name, state, system };
}

// invariant: the images are drawn only from an answer that lists them, each with a name the engine writes, a system and
// one of the words of its state; one image the desktop cannot read makes the whole list none, never a list with a gap.
function imagesIn(told: Told): readonly Image[] | undefined {
    if (told.kind !== 'answer') {
        return undefined;
    }
    const listed = fieldOf(told.answer, 'images');
    if (!Array.isArray(listed)) {
        return undefined;
    }
    const images = listed.map((one: unknown) => imageIn(one));
    return images.every((one) => one !== undefined) ? images : undefined;
}

/** The images the engine knows, the store's included, asked once per read by `images.list`, a read with no word. */
export function imagesOf(link: Link, report?: (read: Pending) => void): ImagesRead {
    return (heard) =>
        whenAvailable(
            link,
            { call: 'images.list', input: {}, word: {} },
            (told) => {
                heard(imagesIn(told));
            },
            { report },
        );
}
