import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import type { Image } from '../../contract/documents.ts';
import { compared } from './digest.ts';

// value: a machine as its record says it: its name, its id when it has another, the image it was made from, and the
// system it runs.
export type Made = {
    readonly id?: string;
    readonly image: string;
    readonly name: string;
    readonly system?: string;
};

// value: the machines of this Mac as their records on shelf keep them, each with the image it was made from; it throws
// when one record cannot be read.
export type Inventory = (shelf: Shelf, context: Context) => Promise<readonly Made[]>;

// invariant: machines whose records are not handed, or could not be read, leave every image without the field: an empty
// list says that no machine was made from it, never that nobody knows.
export function madeFrom(inventory?: Inventory, shelf?: Shelf) {
    return async (context: Context, images: readonly Image[]): Promise<readonly Image[]> => {
        if (inventory === undefined || shelf === undefined) {
            return images;
        }
        const made = await inventory(shelf, context).catch(() => undefined);
        return made === undefined
            ? images
            : images.map((image) => ({
                  ...image,
                  machines: made
                      .filter((machine) => machine.image === image.name)
                      .map((machine) => machine.name)
                      .toSorted(compared),
              }));
    };
}
