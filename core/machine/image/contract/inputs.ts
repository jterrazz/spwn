import type { InputOf } from '../../../kernel/call/call.ts';

export const noInput = {} as const;

export const imageInput = { image: { help: 'the image', how: 'argument' } } as const;

export const updateInput = {
    image: {
        help: 'the image to fetch; every image this Mac holds when left out',
        how: 'argument-optional',
    },
} as const;

export const buildInput = {
    machinefile: {
        help: 'the Machinefiles to build the images of, by their Library names or their paths in the project, separated by spaces; every image built before whose guest is gone or whose Machinefile changed when left out',
        how: 'words',
    },
} as const;

export type NoInput = InputOf<typeof noInput>;
export type ImageInput = InputOf<typeof imageInput>;
export type UpdateInput = InputOf<typeof updateInput>;
export type BuildInput = InputOf<typeof buildInput>;
