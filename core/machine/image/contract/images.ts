import type { Acts, Confirms, Reads } from '../../../kernel/call/call.ts';
import { libraryName } from '../../machinefile/contract/machinefile.ts';
import { built, deleted, image, images, updated } from './documents.ts';
import type { Built, Deleted, Image, Images, Updated } from './documents.ts';
import { buildInput, imageInput, noInput, updateInput } from './inputs.ts';
import { buildFailed, hostFailed, noImage, noRecipe, running, unpinned } from './modes.ts';

// value: the states of an image on this Mac: held at the digest this build pins, not held, held at another, or being
// fetched by this engine now (plan amendment 146).
export const here = 'here';
export const absent = 'absent';
export const older = 'older';
export const fetching = 'fetching';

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
    errors: [noImage, noRecipe, unpinned, buildFailed, running, hostFailed],
    example: 'images update macos',
    far: true,
    inputs: updateInput,
    lasts: 'operation',
    mark: 'acts',
    name: 'images.update',
    summary:
        'Fetch the image named, or each one this Mac holds, by the digest this build pins, unless held at it already; an image of the Library is built from its file instead, unless built from it as it reads now.',
};

// invariant: a build names a path of the Mac that answers when one of its words names no file of the Library, so a far
// build of a file of the project is refused before it runs.
export const build: Acts<typeof buildInput, Built> = {
    answers: built,
    errors: [noRecipe, unpinned, buildFailed, running, hostFailed],
    example: 'images build machines/development-linux.yaml',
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
        'Build the image a Machinefile declares, from the base its `vm.image.from` pins by digest; bare, every image built before whose guest is gone or whose Machinefile changed. Asks nothing.',
};

// value: Go's `Delete`, named `remove` here since `delete` is a word of the language.
export const remove: Confirms<typeof imageInput, Deleted> = {
    answers: deleted,
    confirm: (input) => ({
        consequence: `the image ${input.image}, until it is fetched again`,
    }),
    errors: [noImage, running, hostFailed],
    example: 'images delete macos --confirm macos',
    far: true,
    inputs: imageInput,
    mark: 'confirm',
    name: 'images.delete',
    names: 'image',
    summary: 'Delete an image from this Mac; the machines made from it keep their own disks.',
};
