import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Pulled } from '../../../../hypervisor/contract/pulls.ts';
import type { Made } from '../../application/made.ts';
import { buildGuestOf } from '../../domain/image.ts';
import type { Unfinished } from './build.ts';
import { holdersOf } from './holders.ts';
import type { Holding } from './holders.ts';
import type { ImageRecord } from './record.ts';
import { uncancelled } from './undo.ts';

// value: what is read to say which images of a registry something here still uses: the records of the images, the
// builds underway or cut, and the machines, each with the image it was made from.
export type Using = {
    readonly book: Book<ImageRecord>;
    readonly machines?: ((context: Context) => Promise<readonly Made[]>) | undefined;
    readonly open: (context: Context) => Promise<Hypervisor>;
    readonly unfinished?: ((context: Context) => Promise<readonly Unfinished[]>) | undefined;
};

// value: an image of a registry that no image and no build names; `machines` is there when a machine may share its
// disk, naming the ones that may, and empty when nobody can say which.
export type Left = Pulled & { readonly machines?: readonly string[] };

type Uses = { readonly holding: Holding; readonly used: ReadonlySet<string> };

// value: what uses the images fetched, as if the image `gone` names, and what was cut of its build, were deleted.
// invariant: a record that cannot be read may name any source, so none is said unused beside it. The guests are read
// before the records, so one made meanwhile is never taken for a stranger's.
async function usesOf(context: Context, at: Using, gone?: string): Promise<Uses> {
    const opened = await at.open(context);
    const guests = await opened.guests(context);
    const [entries, damaged] = await at.book.list(context);
    if (damaged.length > 0) {
        throw new Error('The image inventory is damaged.');
    }
    const builds = (await at.unfinished?.(context)) ?? [];
    const bench = gone === undefined ? undefined : buildGuestOf(gone);
    const holding = await holdersOf(
        context,
        at.machines &&
            (async (asked) => {
                const made = await at.machines?.(asked);
                return (made ?? []).filter((one) => (one.id ?? one.name) !== bench);
            }),
        {
            guests: guests.map((one) => one.name),
            named: [
                ...entries.map((entry) => entry.key),
                ...builds.map((build) => build.guest),
                ...(bench === undefined ? [] : [bench]),
            ],
        },
    );
    const used = new Set([
        ...entries.filter((entry) => entry.key !== gone).map((entry) => entry.document.source),
        ...builds.filter((build) => build.guest !== bench).map((build) => build.base),
    ]);
    return { holding, used };
}

async function isFree(
    context: Context,
    at: Using,
    source: string,
    gone?: string,
): Promise<boolean> {
    const { holding, used } = await usesOf(context, at, gone);
    return !used.has(source) && holding(source) === undefined;
}

// value: the images of a registry that no image and no build names: what a deletion, or a fetch cut, left on the disk.
export async function pulledLeft(context: Context, at: Using): Promise<readonly Left[]> {
    const { pulls } = await at.open(context);
    const kept = (await pulls?.list(context)) ?? [];
    if (kept.length === 0) {
        return [];
    }
    const { holding, used } = await usesOf(context, at);
    return kept
        .filter((one) => !used.has(one.source))
        .map((one) => {
            const machines = holding(one.source);
            return machines === undefined ? one : { ...one, machines };
        });
}

// value: of the sources named, the ones left that Spwn fetched and that no machine may share, freed; it answers the
// ones that went.
export async function pulledFreed(
    context: Context,
    at: Using,
    sources: readonly string[],
): Promise<readonly string[]> {
    const { pulls } = await at.open(context);
    const left = await pulledLeft(context, at);
    const gone: string[] = [];
    for (const { source } of left.filter(
        (one) => one.ours && one.machines === undefined && sources.includes(one.source),
    )) {
        const unused = async () => await isFree(context, at, source);
        if ((await pulls?.free(context, source, unused)) === true) {
            gone.push(source);
        }
    }
    return gone;
}

// invariant: an image deleted takes what it came from with it, unless another image, a build or a machine that may
// share it is there, or nobody can tell. The image is gone already, so what could not go fails nothing: it is said left.
export async function sourceFreed(
    context: Context,
    at: Using,
    { source }: Pick<ImageRecord, 'source'>,
): Promise<void> {
    const going = uncancelled(context);
    const unused = async (): Promise<boolean> => await isFree(going, at, source);
    try {
        if (await unused()) {
            const { pulls } = await at.open(going);
            await pulls?.free(going, source, unused);
        }
    } catch {
        // invariant: what is still there is listed by `pulledLeft`, with its way out.
    }
}

// value: what the question of a delete says goes besides the image: what it was fetched from, with its size; empty when
// that stays, or when nobody can tell.
export async function goingWith(context: Context, at: Using, name: string): Promise<string> {
    try {
        const [record] = await at.book.get(context, name);
        const { pulls } = await at.open(context);
        const kept = (await pulls?.list(context)) ?? [];
        const pulled = kept.find((one) => one.ours && one.source === record?.source);
        if (record?.name !== name || pulled === undefined) {
            return '';
        }
        const { source, taken } = pulled;
        const size =
            taken === undefined ? 'whose size is not known' : `${(taken / 1024).toFixed(1)} GB`;
        return (await isFree(context, at, source, name))
            ? `the copy downloaded for it goes too, ${size}`
            : '';
    } catch {
        return '';
    }
}
