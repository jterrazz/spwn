import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Download, Image } from '../../contract/documents.ts';

type Downloads = (
    context: Context,
    names: readonly string[],
) => Promise<ReadonlyMap<string, Download>>;

// invariant: an image says what its delete does to the copy downloaded for it only when that was read: a read that
// failed leaves it out, as one with no copy here.
export function downloadedBy(downloads: Downloads) {
    return async (context: Context, images: readonly Image[]): Promise<readonly Image[]> => {
        const names = images.filter((one) => one.state !== 'absent').map((one) => one.name);
        if (names.length === 0) {
            return images;
        }
        const read = await downloads(context, names).catch(() => undefined);
        return images.map((image) => {
            const download = read?.get(image.name);
            return download === undefined ? image : { ...image, download };
        });
    };
}
