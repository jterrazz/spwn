import type { ImageWay } from '../../../application/fleet/exposed.ts';
import type { Image } from '../../../application/fleet/model.ts';
import { UNSERVED } from '../../../application/fleet/read.ts';
import { everyOf, isObject, listOf, numberOf, textOf } from './fleet/asked.ts';
import { gbOf } from './fleet/sized.ts';

// value: the words an image's state on this Mac is said in, as `images.list` says them.
const STATES = ['absent', 'fetching', 'here', 'interrupted', 'older'] as const;

// value: a name of an image as the window says one: a single word of at most 128 characters, with no space.
const NAME = /^\S{1,128}$/u;

// value: the act that ends what was left, on the one name it says. A build from a Machinefile is no act of this window.
function wayIn(value: unknown): { readonly way?: ImageWay } {
    const [act, image] = [textOf(value, 'act'), textOf(value, 'image')];
    const known = act === 'again' || act === 'delete' || act === 'finish';
    return known && image !== undefined && textOf(value, 'machinefile') === undefined
        ? { way: { act, image } }
        : {};
}

function doubtIn(value: Readonly<Record<string, unknown>>): Pick<Image, 'doubt' | 'unproved'> {
    const doubt = textOf(value, 'doubt');
    return value.unproved === undefined
        ? {}
        : { ...(doubt === undefined ? {} : { doubt }), unproved: true };
}

// invariant: machines the engine does not say, or that were not read, are unserved: an image is never said unused
// invariant: for want of an answer.
const usersIn = (value: unknown): Image['usedBy'] =>
    everyOf(listOf(value, 'machines'), (one) => (typeof one === 'string' ? one : undefined)) ??
    UNSERVED;

// invariant: a size the engine does not say, or that was not measured, is unserved, and so is a zero.
function sizeIn(value: unknown): Pick<Image, 'size' | 'volume'> {
    const [size = 0, volume] = [numberOf(value, 'size'), textOf(value, 'volume')];
    return {
        size: size > 0 ? gbOf(size) : UNSERVED,
        ...(volume === undefined ? {} : { volume }),
    };
}

// value: the copy downloaded for an image, which its delete frees too unless it says why it stays.
function downloadIn(value: Readonly<Record<string, unknown>>): Pick<Image, 'download'> {
    if (!isObject(value.download)) {
        return {};
    }
    const [size = 0, stays] = [numberOf(value.download, 'size'), textOf(value.download, 'stays')];
    return {
        download: {
            ...(size > 0 ? { size: gbOf(size) } : {}),
            ...(stays === undefined ? {} : { stays }),
        },
    };
}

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
    const [repair, source] = [textOf(value, 'repair'), textOf(value, 'source')];
    return {
        ...(repair === undefined ? {} : { repair }),
        ...(isObject(value)
            ? { ...doubtIn(value), ...downloadIn(value), ...wayIn(value.way) }
            : {}),
        name,
        state,
        system,
        ...sizeIn(value),
        ...(source === undefined || source === '' ? {} : { source }),
        usedBy: usersIn(value),
    };
}

// invariant: one unreadable image makes the whole list unreadable.
export function imagesIn(answer: unknown): readonly Image[] | undefined {
    return isObject(answer) ? everyOf(answer.images, imageIn) : undefined;
}
