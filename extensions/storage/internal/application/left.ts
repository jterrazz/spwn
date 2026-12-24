import { thisMac } from '@spwn/core/extension';
import type { Context, Fetched, Home, Machine } from '@spwn/core/extension';

import { fetchedImages } from '../../contract/acts.ts';
import { homeCache, unreadable } from '../../contract/storage.ts';
import type { LeftImage } from '../../contract/usage.ts';

type Reach = NonNullable<Home['fetched']>;

// value: the images fetched for the machines that nothing uses any more, as a read says them; none when this machine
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

export function leftSaid(left: readonly Fetched[]): readonly LeftImage[] {
    return left.map(({ ours, source, taken }) => ({
        ours,
        source,
        ...(taken === undefined ? {} : { size: taken }),
    }));
}

// invariant: the images are This Mac's: a free of them on any other machine is refused before anything is asked of it.
export async function reachOf(context: Context, machine: Machine): Promise<Reach> {
    if (machine.name() !== thisMac) {
        throw homeCache.of(`${machine.name()}: the fetched images are kept on This Mac alone`);
    }
    try {
        const { fetched } = await machine.home(context);
        return fetched ?? { free: async () => await none(), list: async () => await none() };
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

// value: the ones a free takes: those Spwn is proved to have fetched.
export function sourcesOf(left: readonly Fetched[]): readonly string[] {
    return left.filter((one) => one.ours).map((one) => one.source);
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
    const steps = left.map((one) =>
        one.ours
            ? `Delete the fetched image ${one.source}: ${sizeOfImage(one)}`
            : `Leave the fetched image ${one.source}: ${sizeOfImage(one)}; Spwn cannot tell who fetched it`,
    );
    return {
        seen: markOfImages(left),
        steps: steps.length === 0 ? ['Find no fetched image that nothing uses'] : steps,
        writes: sourcesOf(left),
    };
}
