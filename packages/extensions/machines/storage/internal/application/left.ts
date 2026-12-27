import { thisMac } from '@spwn/core/extension';
import type { Context, Fetched, Home, Machine } from '@spwn/core/extension';

import { fetchedImages } from '../../contract/acts.ts';
import { homeCache, unreadable } from '../../contract/storage.ts';
import type { FetchedImages, LeftImage } from '../../contract/usage.ts';

type Reach = NonNullable<Home['fetched']>;

// value: the images fetched for the machines that no image uses any more, as a read says them; none when this machine
// keeps none, or when they could not be read, which never costs the read of its disk.
export async function fetchedOn(
    context: Context,
    machine: Machine,
): Promise<readonly Fetched[] | undefined> {
    if (machine.name() !== thisMac) {
        return undefined;
    }
    try {
        const home = await machine.home(context);
        return await home.fetched?.list(context);
    } catch {
        return undefined;
    }
}

type Sized = Pick<Fetched, 'source' | 'taken'>;

// value: every image fetched for the machines, used or not: `none` on a machine whose engine keeps none, and `unread`
// when they could not be read, which is never said zero.
export async function allOn(
    context: Context,
    machine: Machine,
): Promise<'none' | 'unread' | readonly Sized[]> {
    if (machine.name() !== thisMac) {
        return 'none';
    }
    try {
        const home = await machine.home(context);
        return (await home.fetched?.all(context)) ?? 'none';
    } catch {
        return 'unread';
    }
}

// value: what the images fetched take, and what a free gives back of it.
// invariant: only an image a free takes, whose disk nothing shares, is counted as given back; with one of those not
// sized, or with nobody able to say what is left, no figure is.
export function sumOf(
    all: 'none' | 'unread' | readonly Sized[],
    left: readonly Fetched[] | undefined,
): 'none' | 'unread' | FetchedImages {
    if (all === 'none' || all === 'unread') {
        return all;
    }
    const unsized = all.filter((one) => one.taken === undefined).length;
    const going = left === undefined ? undefined : goingOf(left);
    const known = going?.every((one) => one.taken !== undefined) === true;
    return {
        size: takenOf(all),
        ...(unsized === 0 ? {} : { unsized }),
        ...(going !== undefined && known ? { frees: takenOf(going) } : {}),
    };
}

function takenOf(images: readonly Sized[]): number {
    return images.reduce((sum, { taken = 0 }) => sum + taken, 0);
}

export function leftSaid(left: readonly Fetched[]): readonly LeftImage[] {
    return left.map(({ machines, ours, source, stays, taken }) => ({
        ours,
        source,
        ...(machines === undefined
            ? taken === undefined
                ? {}
                : { size: taken }
            : { machines: [...machines] }),
        ...(stays === undefined ? {} : { stays }),
    }));
}

// invariant: the images are This Mac's: a free of them on any other machine is refused before anything is asked of it.
export async function reachOf(context: Context, machine: Machine): Promise<Reach> {
    if (machine.name() !== thisMac) {
        throw homeCache.of(`${machine.name()}: the fetched images are kept on This Mac alone`);
    }
    try {
        const { fetched } = await machine.home(context);
        return (
            fetched ?? {
                all: async () => await none(),
                free: async () => await none(),
                list: async () => await none(),
            }
        );
    } catch (error) {
        throw unreadable.because('the fetched images', error);
    }
}

async function none(): Promise<readonly never[]> {
    return await Promise.resolve([]);
}

export async function listedOf(
    context: Context,
    machine: Machine,
    reach?: Reach,
): Promise<readonly Fetched[]> {
    const { list } = reach ?? (await reachOf(context, machine));
    try {
        return await list(context);
    } catch (error) {
        throw unreadable.because('the fetched images', error);
    }
}

// value: the ones a free takes: those Spwn is proved to have fetched, and whose disk no machine may share.
export function goingOf<T extends Pick<Fetched, 'machines' | 'ours'>>(
    left: readonly T[],
): readonly T[] {
    return left.filter((one) => one.ours && one.machines === undefined);
}

export function sourcesOf(left: readonly Fetched[]): readonly string[] {
    return goingOf(left).map((one) => one.source);
}

export function markOfImages(left: readonly Fetched[]): string {
    return [fetchedImages, ...sourcesOf(left).toSorted()].join('\n');
}

export function sizeOfImage({ taken }: Fetched): string {
    return taken === undefined ? 'its size is not known' : `${String(taken)} MB`;
}

// value: what a free of the fetched images would do, one step for each image, the ones it leaves said with why.
export async function foretoldImages(context: Context, machine: Machine) {
    const left = await listedOf(context, machine);
    const steps = left.map((one) => {
        const { source, stays } = one;
        return stays === undefined
            ? `Delete the fetched image ${source}: ${sizeOfImage(one)}`
            : `Leave the fetched image ${source}: ${stays}`;
    });
    return {
        seen: markOfImages(left),
        steps: steps.length === 0 ? ['Find no fetched image that nothing uses'] : steps,
        writes: sourcesOf(left),
    };
}
