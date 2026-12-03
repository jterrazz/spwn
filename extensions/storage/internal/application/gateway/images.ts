import type { Context } from '@spwn/core/extension';

// value: where the host keeps the images of its machines, whatever the place.
export type Images = {
    // invariant: what the folder keeps is answered in bytes; a folder that is not there yet keeps zero.
    readonly kept: (context: Context, folder: string) => Promise<number>;
};
