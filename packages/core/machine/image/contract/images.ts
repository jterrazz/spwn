import type { Confirms, Plans, Reads } from '../../../kernel/call/call.ts';
import { only } from '../../../kernel/call/opened.ts';
import { changed } from '../../../kernel/confirmation/known.ts';
import { libraryName } from '../../machinefile/contract/machinefile.ts';
import { cancelled, cancelledLeft } from './cancelled.ts';
import { built, deleted, image, images, updated } from './documents.ts';
import type { Built, Deleted, Image, Images, Updated } from './documents.ts';
import { buildInput, imageInput, noInput, updateInput } from './inputs.ts';
import {
    buildFailed,
    buildLeft,
    hostFailed,
    nameHeld,
    noImage,
    noRecipe,
    noRoom,
    occupied,
    running,
    unpinned,
    unproved,
} from './modes.ts';

// value: the states of an image on this Mac: held at the digest this build pins, not held, held at another, being
// fetched by this engine now, or left unfinished by an interrupted build or update.
export const here = 'here';
export const absent = 'absent';
export const older = 'older';
export const fetching = 'fetching';
export const interrupted = 'interrupted';

// value: how long the images are worth showing: until an act that fetches, builds or drops one, or a machine that uses
// one. `tart pull` run by hand is no act of Spwn, so six minutes at most.
export const list: Reads<typeof noInput, Images> = {
    answers: images,
    errors: [hostFailed],
    example: 'images list',
    far: true,
    fresh: {
        after: [
            'images.*',
            'machines.*',
            'machinefile.*',
            'library.*',
            'sources.*',
            'storage.*',
            'memory.reset',
            'needs.fix',
            'setup.init',
        ],
        most: 360,
    },
    inputs: noInput,
    mark: 'reads',
    name: 'images.list',
    // invariant: where an image comes from, what this Mac keeps of it and the machines made from it are left out.
    scope: {
        needs: 'machines:manage',
        tells: (all) => ({
            images: all.images.map((one) => ({
                ...only(one, ['name', 'size', 'system']),
                source: '',
                state: '',
            })),
        }),
    },
    summary: 'List the images this build knows, each with whether this Mac holds it.',
};

export const show: Reads<typeof imageInput, Image> = {
    answers: image,
    errors: [noImage, hostFailed],
    example: 'images show macos',
    far: true,
    inputs: imageInput,
    mark: 'reads',
    name: 'images.show',
    scope: 'never',
    summary:
        'Read one image: its system, its source pinned by digest, and whether this Mac holds it.',
};

export const update: Plans<typeof updateInput, Updated> = {
    answers: updated,
    errors: [
        noImage,
        noRecipe,
        unpinned,
        buildFailed,
        buildLeft,
        running,
        occupied,
        unproved,
        noRoom,
        nameHeld,
        cancelled,
        cancelledLeft,
        hostFailed,
    ],
    example: 'images update macos',
    far: true,
    halts: true,
    inputs: updateInput,
    lasts: 'operation',
    mark: 'plans',
    name: 'images.update',
    scope: 'never',
    summary:
        'Fetch the image named, or each one this Mac holds, at the digest this build pins, or build it from its Library file. One already current is left alone. A new copy is made beside the old one, which goes only once the new one is whole.',
};

// invariant: a build names a path of the Mac that answers when one of its words names no file of the Library, so a far
// build of a file of the project is refused before it runs.
export const build: Plans<typeof buildInput, Built> = {
    answers: built,
    errors: [
        noRecipe,
        unpinned,
        buildFailed,
        buildLeft,
        running,
        occupied,
        unproved,
        noRoom,
        nameHeld,
        cancelled,
        cancelledLeft,
        hostFailed,
    ],
    example: 'images build @spwn/ubuntu-24.04',
    far: true,
    halts: true,
    here: (input) =>
        input.machinefile
            .split(/\s+/u)
            .filter((word) => word !== '')
            .some((word) => !libraryName(word)),
    inputs: buildInput,
    lasts: 'operation',
    mark: 'plans',
    name: 'images.build',
    scope: 'never',
    summary:
        'Build from one or more Machinefiles with a digest pinned in `vm.image.from`. An image already held under that name is replaced only once the new one is whole.',
};

// value: what a delete of that image takes, said before it: under the name of a build guest or of a copy, the guest an
// interrupted build or update left.
function lost(name: string): string {
    if (name.startsWith('build-')) {
        return `what has the name ${name}, with its disk: the guest an interrupted build left, or the image of that name`;
    }
    if (name.startsWith('next-')) {
        return `what has the name ${name}, with its disk: the new copy an interrupted update left, or the image of that name`;
    }
    return `the image ${name}, until it is fetched or built again`;
}

// value: Go's `Delete`, named `remove` here since `delete` is a word of the language.
export const remove: Confirms<typeof imageInput, Deleted> = {
    answers: deleted,
    confirm: (input) => ({ consequence: lost(input.image) }),
    errors: [noImage, buildLeft, running, occupied, unproved, changed, hostFailed],
    example: 'images delete macos --confirm macos',
    far: true,
    inputs: imageInput,
    mark: 'confirm',
    name: 'images.delete',
    names: 'image',
    scope: 'never',
    summary: 'Delete an image from this Mac; the machines made from it keep their own disks.',
};
