import type { Acts, Confirms, Reads } from '../../../kernel/call/call.ts';
import { libraryName } from '../../machinefile/contract/machinefile.ts';
import { built, deleted, image, images, updated } from './documents.ts';
import type { Built, Deleted, Image, Images, Updated } from './documents.ts';
import { buildInput, deleteInput, imageInput, noInput, updateInput } from './inputs.ts';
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
// fetched by this engine now (plan amendment 146), or left unfinished by an interrupted build or update.
export const here = 'here';
export const absent = 'absent';
export const older = 'older';
export const fetching = 'fetching';
export const interrupted = 'interrupted';

export const list: Reads<typeof noInput, Images> = {
    answers: images,
    errors: [hostFailed],
    example: 'images list',
    far: true,
    inputs: noInput,
    mark: 'reads',
    name: 'images.list',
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
    summary:
        'Read one image: its system, its source pinned by digest, and whether this Mac holds it.',
};

export const update: Acts<typeof updateInput, Updated> = {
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
        hostFailed,
    ],
    example: 'images update macos',
    far: true,
    inputs: updateInput,
    lasts: 'operation',
    mark: 'acts',
    name: 'images.update',
    summary:
        'Fetch the image named, or each one this Mac holds, at the digest this build pins, or build it from its Library file. One already current is left alone. A new copy is made beside the old one, which goes only once the new one is whole.',
};

// invariant: a build names a path of the Mac that answers when one of its words names no file of the Library, so a far
// build of a file of the project is refused before it runs.
export const build: Acts<typeof buildInput, Built> = {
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
        hostFailed,
    ],
    example: 'images build @spwn/ubuntu-24.04',
    far: true,
    here: (input) =>
        input.machinefile
            .split(/\s+/u)
            .filter((word) => word !== '')
            .some((word) => !libraryName(word)),
    inputs: buildInput,
    mark: 'acts',
    name: 'images.build',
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
export const remove: Confirms<typeof deleteInput, Deleted> = {
    answers: deleted,
    confirm: (input) => ({ consequence: lost(input.image) }),
    errors: [noImage, buildLeft, running, occupied, unproved, hostFailed],
    example: 'images delete macos --confirm macos',
    far: true,
    inputs: deleteInput,
    mark: 'confirm',
    name: 'images.delete',
    names: 'image',
    summary: 'Delete an image from this Mac; the machines made from it keep their own disks.',
};

// value: the refusals a face with a person asks the name of the image for, then calls again with it: the name each
// refusal opens with.
export const asking = [update, build, remove].map(({ name }) => ({
    call: name,
    input: 'unproved',
    names: (subject: string) => subject.split(': ', 1)[0] ?? '',
    refused: unproved,
}));
