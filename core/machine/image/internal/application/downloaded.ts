import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Download, Image } from '../../contract/documents.ts';

type Going = (context: Context, names: readonly string[]) => Promise<ReadonlyMap<string, Download>>;

// invariant: an image says the copy its delete frees only when that was read: a read that failed leaves it out, as one
// that stays.
export function downloadedBy(going: Going) {
    return async (context: Context, images: readonly Image[]): Promise<readonly Image[]> => {
        const names = images.filter((one) => one.state !== 'absent').map((one) => one.name);
        if (names.length === 0) {
            return images;
        }
        const read = await going(context, names).catch(() => undefined);
        return images.map((image) => {
            const download = read?.get(image.name);
            return download === undefined ? image : { ...image, download };
        });
    };
}
