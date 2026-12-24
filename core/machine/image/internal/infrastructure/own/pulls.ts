import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Pulled } from '../../../../hypervisor/contract/pulls.ts';
import type { Download } from '../../../contract/documents.ts';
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

type Kept = {
    readonly builds: readonly Unfinished[];
    readonly entries: Awaited<ReturnType<Book<ImageRecord>['list']>>[0];
    readonly guests: readonly string[];
    readonly made: readonly Made[] | undefined;
};

// value: what is on this Mac now that may use an image fetched; machines that cannot be read are said unread.
// invariant: a record that cannot be read may name any source, so none is said unused beside it. The guests are read
// before the records, so one made meanwhile is never taken for a stranger's.
async function keptOf(context: Context, at: Using): Promise<Kept> {
    const opened = await at.open(context);
    const guests = await opened.guests(context);
    const [entries, damaged] = await at.book.list(context);
    if (damaged.length > 0) {
        throw new Error('The image inventory is damaged.');
    }
    const builds = (await at.unfinished?.(context)) ?? [];
    const made = await at.machines?.(context).catch(() => undefined);
    return { builds, entries, guests: guests.map((one) => one.name), made };
}

// value: what uses the images fetched, as if the image `gone` names, and what was cut of its build, were deleted.
function usesOf({ builds, entries, guests, made }: Kept, gone?: string): Uses {
    const bench = gone === undefined ? undefined : buildGuestOf(gone);
    const holding = holdersOf(
        made?.filter((one) => (one.id ?? one.name) !== bench),
        {
            guests,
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

const isFree = ({ holding, used }: Uses, source: string): boolean =>
    !used.has(source) && holding(source) === undefined;

// value: the images of a registry that no image and no build names: what a deletion, or a fetch cut, left on the disk.
export async function pulledLeft(context: Context, at: Using): Promise<readonly Left[]> {
    const { pulls } = await at.open(context);
    const kept = (await pulls?.list(context)) ?? [];
    if (kept.length === 0) {
        return [];
    }
    const { holding, used } = usesOf(await keptOf(context, at));
    return kept
        .filter((one) => !used.has(one.source))
        .map((one) => {
            const machines = holding(one.source);
            return machines === undefined ? one : { ...one, machines };
        });
}

// value: of the sources named, the ones left that Spwn fetched and that no machine may share, freed; it answers the
// ones that went. One that fails after some went says which.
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
        const unused = async () => isFree(usesOf(await keptOf(context, at)), source);
        try {
            if ((await pulls?.free(context, source, unused)) === true) {
                gone.push(source);
            }
        } catch (error) {
            throw gone.length === 0 ? error : from(error).adding(`gone: ${gone.join(', ')}`);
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
    const unused = async (): Promise<boolean> => isFree(usesOf(await keptOf(going, at)), source);
    try {
        if (await unused()) {
            const { pulls } = await at.open(going);
            await pulls?.free(going, source, unused);
        }
    } catch {
        // invariant: what is still there is listed by `pulledLeft`, with its way out.
    }
}

// value: what the delete of each image named frees besides it, the copy downloaded for it, by the name of the image; one
// whose copy stays has none.
export async function goingOf(
    context: Context,
    at: Using,
    names: readonly string[],
): Promise<ReadonlyMap<string, Download>> {
    const { pulls } = await at.open(context);
    const ours = ((await pulls?.list(context)) ?? []).filter((one) => one.ours);
    if (ours.length === 0) {
        return new Map();
    }
    const kept = await keptOf(context, at);
    const going = new Map<string, Download>();
    for (const { document: record, key } of kept.entries) {
        const pulled = ours.find((one) => one.source === record.source);
        const asked = key === record.name && names.includes(key);
        if (asked && pulled !== undefined && isFree(usesOf(kept, key), pulled.source)) {
            going.set(key, pulled.taken === undefined ? {} : { size: pulled.taken });
        }
    }
    return going;
}

// value: what the question of a delete says goes besides the image: what it was fetched from, with its size; empty when
// that stays, or when nobody can tell.
export async function goingWith(context: Context, at: Using, name: string): Promise<string> {
    try {
        const all = await goingOf(context, at, [name]);
        const going = all.get(name);
        if (going === undefined) {
            return '';
        }
        const { size } = going;
        const said =
            size === undefined ? 'whose size is not known' : `${(size / 1024).toFixed(1)} GB`;
        return `the copy downloaded for it goes too, ${said}`;
    } catch {
        return '';
    }
}
