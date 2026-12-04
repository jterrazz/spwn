import type { Cell, PageDocument, Tone } from '@spwn/core/extension/display';

import type { Choice, Image } from '../../../application/gateway/engine.ts';
import { badge, call, plain, pressed, quiet } from '../demo/cells.ts';

// value: the calls the page Images and New machine make of the engine: the images it lists, an image fetched by the
// value: digest this build pins, one deleted from this Mac, and a machine made of one (plan amendment 140 (a)).
export const LISTED = 'images.list';
export const FETCH = 'images.update';
export const DELETE = 'images.delete';
export const CREATE = 'machines.create';

// value: the input of New machine its image is chosen for.
export const IMAGE = 'image';

// value: how each state of an image on this Mac is said, in its tone.
const SAID: Readonly<Record<Image['state'], readonly [tone: Tone, text: string]>> = {
    absent: ['plain', 'Not on this Mac'],
    here: ['ok', 'On this Mac'],
    older: ['warn', 'An older one on this Mac'],
};

// value: what Fetch is called on an image, by its state: fetched, or brought to the digest this build pins.
const FETCHED: Readonly<Record<Image['state'], string>> = {
    absent: 'Fetch',
    here: 'Fetch again',
    older: 'Update',
};

// invariant: each image has its Fetch, which asks nothing, since `images update` asks nothing; one on this Mac has its
// invariant: Delete too, which asks its name typed, as `images delete --confirm <name>` does, and is made on it.
function row(image: Image): Cell[] {
    const [tone, text] = SAID[image.state];
    return [
        plain(image.name),
        quiet(image.system),
        badge(tone, text),
        pressed(call(FETCHED[image.state], FETCH, { arguments: { image: image.name } })),
        image.state === 'absent'
            ? quiet('')
            : pressed(
                  call('Delete', DELETE, {
                      asks: { input: IMAGE, kind: 'name' },
                      target: image.name,
                      weight: 'danger',
                  }),
              ),
    ];
}

function counted(images: readonly Image[]): string {
    const here = images.filter((one) => one.state !== 'absent').length;
    return `${String(here)} of ${String(images.length)} on this Mac`;
}

/**
 * The page Images, the desktop's own, drawn from what `images.list` answered: every image the engine knows, the
 * store's included, its state on this Mac, Fetch on each and Delete on one this Mac holds; while nothing answered, it
 * says the images are not read, and when they could not be read, says so, never that there are none.
 */
export function imagesPage(images: readonly Image[] | 'unread' | undefined): PageDocument {
    if (images === undefined || images === 'unread') {
        return {
            blocks: [
                {
                    kind: 'words',
                    text:
                        images === undefined
                            ? 'Not read yet: the engine is asked for the images it knows.'
                            : 'Not read: the engine did not list its images. The command spwn images list reads them.',
                    title: 'Images',
                },
            ],
            says: 'The images machines are made from · Not read',
        };
    }
    return {
        blocks: [
            {
                columns: ['Image', 'System', 'State', '', ''],
                kind: 'table',
                none: 'The engine knows no image.',
                rows: images.map((image) => row(image)),
                title: '',
            },
            {
                kind: 'words',
                text: 'A machine is made from an image of this Mac. New machine fetches the one chosen when this Mac does not hold it; a machine keeps its own disk when its image is deleted.',
                title: '',
            },
        ],
        says: `The images machines are made from · ${counted(images)}`,
    };
}

/**
 * The images New machine offers, every one the engine knows, each read with its system, and whether choosing it
 * fetches it first.
 */
export function imageChoices(images: readonly Image[]): readonly Choice[] {
    return images.map((image) => ({
        label:
            image.state === 'here'
                ? `${image.name} · ${image.system}`
                : `${image.name} · ${image.system} · fetched first`,
        value: image.name,
    }));
}
