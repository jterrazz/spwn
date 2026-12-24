import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Pulled } from '../../../../hypervisor/contract/pulls.ts';
import type { Unfinished } from './build.ts';
import type { ImageRecord } from './record.ts';
import { uncancelled } from './undo.ts';

// value: what is read to say which images of a registry something here still uses: the records of the images, the
// builds underway or cut, and the machines, each with the image it was made from; none when nobody hands them.
export type Using = {
    readonly book: Book<ImageRecord>;
    readonly machines?:
        | ((context: Context) => Promise<readonly { readonly image: string }[]>)
        | undefined;
    readonly open: (context: Context) => Promise<Hypervisor>;
    readonly unfinished?: ((context: Context) => Promise<readonly Unfinished[]>) | undefined;
};

// value: an image deleted: its name, and the source its record named.
type Gone = Pick<ImageRecord, 'name' | 'source'>;

// invariant: a record that cannot be read may name any source, so none is said unused beside it.
async function usedBy(context: Context, at: Using): Promise<ReadonlySet<string>> {
    const [entries, damaged] = await at.book.list(context);
    if (damaged.length > 0) {
        throw new Error('The image inventory is damaged.');
    }
    const builds = (await at.unfinished?.(context)) ?? [];
    return new Set([
        ...entries.map((entry) => entry.document.source),
        ...builds.map((build) => build.base),
    ]);
}

// value: the images of a registry that no image and no build names: what a deletion, or a fetch cut, left on the disk.
export async function pulledLeft(context: Context, at: Using): Promise<readonly Pulled[]> {
    const { pulls } = await at.open(context);
    if (pulls === undefined) {
        return [];
    }
    const kept = await pulls.list(context);
    const used = await usedBy(context, at);
    return kept.filter((one) => !used.has(one.source));
}

// value: of the sources named, the ones left that Spwn fetched, freed; it answers the ones that went.
export async function pulledFreed(
    context: Context,
    at: Using,
    sources: readonly string[],
): Promise<readonly string[]> {
    const { pulls } = await at.open(context);
    const left = await pulledLeft(context, at);
    const gone: string[] = [];
    for (const { source } of left.filter((one) => one.ours && sources.includes(one.source))) {
        const unused = async () => {
            const used = await usedBy(context, at);
            return !used.has(source);
        };
        if ((await pulls?.free(context, source, unused)) === true) {
            gone.push(source);
        }
    }
    return gone;
}

// invariant: an image deleted takes what it came from with it, unless another image, a build or a machine made from
// it is there, or nobody can tell. The image is gone already, so what could not go fails nothing: it is said left.
export async function sourceFreed(context: Context, at: Using, gone: Gone): Promise<void> {
    const going = uncancelled(context);
    const unused = async (): Promise<boolean> => {
        const made = await at.machines?.(going);
        const used = await usedBy(going, at);
        return made?.every((one) => one.image !== gone.name) === true && !used.has(gone.source);
    };
    try {
        if (await unused()) {
            const { pulls } = await at.open(going);
            await pulls?.free(going, gone.source, unused);
        }
    } catch {
        // invariant: what is still there is listed by `pulledLeft`, with its way out.
    }
}
