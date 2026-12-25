import { thisMac } from '@spwn/core/extension';
import type { Context, Fetched, Home, Machine } from '@spwn/core/extension';

import { fetchedImages } from '../../contract/acts.ts';
import { homeCache, unreadable } from '../../contract/storage.ts';
import type { LeftImage } from '../../contract/usage.ts';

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

export function leftSaid(left: readonly Fetched[]): readonly LeftImage[] {
    return left.map(({ machines, ours, source, taken }) => ({
        ours,
        source,
        ...(machines === undefined
            ? taken === undefined
                ? {}
                : { size: taken }
            : { machines: [...machines] }),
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

// value: the ones a free takes: those Spwn is proved to have fetched, and whose disk no machine may share.
export function goingOf<T extends Pick<Fetched, 'machines' | 'ours'>>(
    left: readonly T[],
): readonly T[] {
    return left.filter((one) => one.ours && one.machines === undefined);
}

export function sourcesOf(left: readonly Fetched[]): readonly string[] {
    return goingOf(left).map((one) => one.source);
}

// value: why an image stays: the machines that may share its disk with what frees it, or nobody to tell whose it is.
export function staysFor({ machines, ours }: Pick<Fetched, 'machines' | 'ours'>): string {
    if (machines === undefined) {
        return ours ? '' : 'Spwn cannot tell who fetched it';
    }
    if (machines.length === 0) {
        return 'a machine may share its disk, and Spwn could not read which';
    }
    const names = machines.join(', ');
    return `${names} may share its disk; it can go once ${machines.length === 1 ? names : 'each'} is deleted`;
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
        const why = staysFor(one);
        return why === ''
            ? `Delete the fetched image ${one.source}: ${sizeOfImage(one)}`
            : `Leave the fetched image ${one.source}: ${why}`;
    });
    return {
        seen: markOfImages(left),
        steps: steps.length === 0 ? ['Find no fetched image that nothing uses'] : steps,
        writes: sourcesOf(left),
    };
}
