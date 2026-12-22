import type { InputOf } from '../../../kernel/call/call.ts';

export const noInput = {} as const;

// value: the name that lets a guest nothing can tell go, typed by a person who read that it may not be Spwn's.
const unproved = {
    help: 'type the name again: Spwn cannot tell whether it made that guest, so it may be yours, and its disk goes for good',
    how: 'flag',
} as const;

export const imageInput = { image: { help: 'the image', how: 'argument' } } as const;

export const updateInput = {
    image: {
        help: 'the image to fetch; every image this Mac holds when left out',
        how: 'argument-optional',
    },
    unproved,
} as const;

export const buildInput = {
    machinefile: {
        help: 'Library names or clean paths under machines/ relative to the current CLI directory, separated by spaces',
        how: 'words',
        path: true,
    },
    unproved,
} as const;

export const deleteInput = { ...imageInput, unproved } as const;

export type NoInput = InputOf<typeof noInput>;
export type ImageInput = InputOf<typeof imageInput>;
