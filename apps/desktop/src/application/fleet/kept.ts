import type { Image, Storage } from './exposed.ts';
import { servedOf } from './read.ts';

// value: a disk is amber once 85% of it is used, on every page that draws one.
export const FULL = 0.85;

// value: the share of a disk in use, in percent, and whether it is almost full.
export function useOf({ free, total }: Storage): { readonly full: boolean; readonly used: number } {
    const used = total > 0 ? 1 - free / total : 0;
    return { full: used >= FULL, used: used * 100 };
}

// value: the System images that stand out of the bar: their GB, and whether the disk already counts them. `shared` when
// value: some were made from one base: the disk holds their common part once and each size counts it, so the GB are the
// value: most they take.
export type Beside = {
    readonly counted: 'maybe' | 'no' | 'yes';
    readonly shared?: true;
    readonly size: number;
};

export type Held = {
    readonly beside?: Beside;
    readonly storage: Storage;
    // value: how many images are here with no size, when others have one; never what an unfinished build left.
    readonly unmeasured: number;
};

const IMAGES = 'System images';
const tenth = (size: number): number => Math.round(size * 10) / 10;

// value: whether two of these images have a part in common: they come from one source, or one was made from the other.
function isShared(images: readonly Image[]): boolean {
    const sources = images.flatMap(({ source }) => source ?? []);
    const names = new Set(images.map(({ name }) => name));
    return new Set(sources).size < sources.length || sources.some((one) => names.has(one));
}

// invariant: the images are a part of the bar only when both reads name the same volume, and then they are taken out of
// invariant: what else it holds, so the parts still make its total. Images that share blocks can say more than that rest:
// invariant: they stand out of the bar then, as those known to share some do, whose sum is no part of a total. A disk whose source already has them as a part is left as it is.
export function withImages(storage: Storage, images: readonly Image[]): Held {
    const here = images.filter((one) => one.state !== 'absent' && one.state !== 'fetching');
    const sizes = here.flatMap((one) => servedOf(one.size) ?? []);
    const shared = isShared(here.filter((one) => servedOf(one.size) !== undefined));
    const known = shared ? { shared } : {};
    const size = tenth(sizes.reduce((sum, one) => sum + one, 0));
    const { parts, rest, volume } = storage;
    if (size === 0 || parts.some((one) => one.name === IMAGES)) {
        return { storage, unmeasured: 0 };
    }
    const unmeasured = here.filter(
        (one) => one.state !== 'interrupted' && servedOf(one.size) === undefined,
    ).length;
    const on = here.find((one) => one.volume !== undefined)?.volume;
    if (on === undefined || volume === undefined) {
        return { beside: { counted: 'maybe', ...known, size }, storage, unmeasured };
    }
    if (on !== volume) {
        return { beside: { counted: 'no', ...known, size }, storage, unmeasured };
    }
    return shared || rest === undefined || rest.size < size
        ? { beside: { counted: 'yes', ...known, size }, storage, unmeasured }
        : {
              storage: {
                  ...storage,
                  parts: [...parts, { name: IMAGES, size }],
                  rest: { name: 'Everything else', size: tenth(rest.size - size) },
              },
              unmeasured,
          };
}
