import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Image } from '../../contract/documents.ts';

// value: what the images of this Mac take on its disk, as their hypervisor counts it: the megabytes of each by its
// name, and the volume they are on, left out when nobody could say it.
export type Taken = {
    readonly sizes: ReadonlyMap<string, number>;
    readonly volume?: string;
};

// invariant: an image that is not here is never sized, and nothing is measured for a list that holds none. A measure
// that failed leaves the images as they are: a size nobody read is left out, never said zero.
export function sizedBy(measure: (context: Context) => Promise<Taken>) {
    return async (context: Context, images: readonly Image[]): Promise<readonly Image[]> => {
        if (images.every((image) => image.state === 'absent')) {
            return images;
        }
        const taken = await measure(context).catch(() => undefined);
        return images.map((image) => {
            const size = image.state === 'absent' ? undefined : taken?.sizes.get(image.name);
            const volume = taken?.volume;
            return size === undefined
                ? image
                : { ...image, size, ...(volume === undefined ? {} : { volume }) };
        });
    };
}
