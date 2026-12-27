import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Image } from '../../contract/documents.ts';
import { fetching, interrupted } from '../../contract/images.ts';
import type { Store } from './gateway/store.ts';
import { saying } from './said.ts';

// value: what interrupted builds and updates left, each said under the name its way out takes: a guest of its own, or
// the image whose new copy only has its name left to take.
export async function left(context: Context, store: Store): Promise<readonly Image[]> {
    const remains = await saying('what interrupted builds left', store.left(context));
    return remains.map(({ doubt, name, repair, source, unproved, way }) => ({
        name,
        repair,
        source,
        state: interrupted,
        system: '',
        ...(unproved === undefined ? {} : { unproved }),
        ...(doubt === undefined ? {} : { doubt }),
        ...(way === undefined ? {} : { way }),
    }));
}

// value: an image as this Mac holds it, with what an interrupted update left of it to finish.
export function marked(image: Image, cut: readonly Image[]): Image {
    const one = cut.find(({ name }) => name === image.name);
    return one?.repair === undefined || image.state === fetching
        ? image
        : {
              ...image,
              repair: one.repair,
              state: interrupted,
              ...(one.way === undefined ? {} : { way: one.way }),
          };
}

// value: the images listed, each marked with what is left of it, then what is left under no image's name.
export function joined(images: readonly Image[], cut: readonly Image[]): readonly Image[] {
    const names = new Set(images.map((image) => image.name));
    return [
        ...images.map((image) => marked(image, cut)),
        ...cut.filter(({ name }) => !names.has(name)),
    ];
}
