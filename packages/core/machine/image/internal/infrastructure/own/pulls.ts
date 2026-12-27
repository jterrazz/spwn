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
import type { ImageRecord } from './record.ts';
import { staysFor, toldOf, unfreed } from './staying.ts';
import { uncancelled } from './undo.ts';

// value: what is read to say which images of a registry something here still uses: the records of the images, the
// builds underway or cut, and the machines, each with the image it was made from.
export type Using = {
    readonly book: Book<ImageRecord>;
    readonly machines?: ((context: Context) => Promise<readonly Made[]>) | undefined;
    readonly open: (context: Context) => Promise<Hypervisor>;
    // value: the images fetched as another part of the same read is reading them, for a read alone; asked afresh when
    // none is handed, as every act does.
    readonly pulled?: ((context: Context) => Promise<readonly Pulled[]>) | undefined;
    readonly unfinished?: ((context: Context) => Promise<readonly Unfinished[]>) | undefined;
};

// value: an image of a registry that no image and no build names; `machines` is there when a machine may share its
// disk, naming the ones that may, and empty when nobody can say which; `stays` says why no free takes it.
export type Left = Omit<Pulled, 'folder' | 'guests'> & {
    readonly machines?: readonly string[];
    readonly stays?: string;
};

type Kept = {
    readonly builds: readonly Unfinished[];
    readonly entries: Awaited<ReturnType<Book<ImageRecord>['list']>>[0];
    readonly made: readonly Made[] | undefined;
    readonly pulled: readonly Pulled[];
};

// value: the images fetched, as the hypervisor lists them.
function pulledBy(open: Using['open']) {
    return async (context: Context): Promise<readonly Pulled[]> => {
        const { pulls } = await open(context);
        return (await pulls?.list(context)) ?? [];
    };
}

// invariant: two parts of one read that ask at once, each with the context of that read, share one look; nothing is
// kept once it ended, so the next read looks again.
function pulledTogether(open: Using['open']): NonNullable<Using['pulled']> {
    const going = new WeakMap<Context, Promise<readonly Pulled[]>>();
    const look = pulledBy(open);
    return async (context) => {
        const asked = going.get(context) ?? look(context);
        going.set(context, asked);
        try {
            return await asked;
        } finally {
            going.delete(context);
        }
    };
}

// value: the images fetched, and what is on this Mac now that may use one. Machines that cannot be read cost their
// names alone: their disks say which image they share.
// invariant: a record that cannot be read may name any source, so none is said unused beside it.
async function keptOf(context: Context, at: Using): Promise<Kept> {
    const pulled = await (at.pulled ?? pulledBy(at.open))(context);
    if (pulled.length === 0) {
        return { builds: [], entries: [], made: [], pulled };
    }
    const [entries, damaged] = await at.book.list(context);
    if (damaged.length > 0) {
        throw new Error('The image inventory is damaged.');
    }
    const builds = (await at.unfinished?.(context)) ?? [];
    const made = await at.machines?.(context).catch(() => undefined);
    return { builds, entries, made, pulled };
}

// value: what uses an image fetched, as if the image `gone` names, and what was cut of its build, were deleted.
function holdsOf({ builds, entries, made }: Kept, one: Pulled, gone?: string) {
    const without = gone === undefined ? [] : [gone, buildGuestOf(gone)];
    const named = entries
        .filter((entry) => entry.document.source === one.source)
        .map((entry) => entry.key);
    const started = builds.filter((build) => build.base === one.source).map((build) => build.guest);
    return {
        folder: one.folder,
        machines: holdersOf(one, made, without),
        needs: [...named, ...started].filter((name) => !without.includes(name)),
        ours: one.ours,
    };
}

function isFree(kept: Kept, source: string): boolean {
    const one = kept.pulled.find((pulled) => pulled.source === source);
    return one !== undefined && staysFor(holdsOf(kept, one)) === '';
}

// value: every image of a registry kept here, used or not, with what its disk takes. A guest made from one shares its
// blocks, so what is said here is on the disk once, and is no promise of what a free gives back.
export async function pulledAll(
    context: Context,
    at: Pick<Using, 'open' | 'pulled'>,
): Promise<readonly Pick<Pulled, 'source' | 'taken'>[]> {
    const pulled = await (at.pulled ?? pulledBy(at.open))(context);
    return pulled.map(({ source, taken }) => ({
        source,
        ...(taken === undefined ? {} : { taken }),
    }));
}

// value: the images of a registry that no image and no build names: what a deletion, or a fetch cut, left on the disk.
export async function pulledLeft(context: Context, at: Using): Promise<readonly Left[]> {
    const kept = await keptOf(context, at);
    const left: Left[] = [];
    for (const pulled of kept.pulled) {
        const holds = holdsOf(kept, pulled);
        const { machines, needs } = holds;
        const { folder: _folder, guests: _guests, ...one } = pulled;
        if (needs.length === 0) {
            const stays = staysFor(holds);
            left.push({
                ...one,
                ...(machines === undefined ? {} : { machines }),
                ...(stays === '' ? {} : { stays }),
            });
        }
    }
    return left;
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
        const unused = async () => isFree(await keptOf(context, at), source);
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

// value: every image fetched, those that nothing here uses any more, and what frees the ones Spwn fetched, which looks
// for itself.
export function pullsOver(at: Using) {
    const looking = { ...at, pulled: pulledTogether(at.open) };
    return {
        all: async (context: Context) => await pulledAll(context, looking),
        free: async (context: Context, sources: readonly string[]) =>
            await pulledFreed(context, at, sources),
        list: async (context: Context) => await pulledLeft(context, looking),
    };
}

function downloadOf(kept: Kept, one: Pulled, gone?: string): Download {
    const stays = staysFor(holdsOf(kept, one, gone));
    return {
        ...(one.taken === undefined ? {} : { size: one.taken }),
        ...(stays === '' ? {} : { stays }),
    };
}

// invariant: an image deleted takes the copy it came from with it, unless something holds that copy or nobody can tell.
// The image is gone already, so what could not go fails nothing: the answer says why it stays, or how much went.
export async function sourceFreed(
    context: Context,
    at: Using,
    { source }: Pick<ImageRecord, 'source'>,
): Promise<Download | undefined> {
    const going = uncancelled(context);
    try {
        const { pulls } = await at.open(going);
        const read = async () => {
            const kept = await keptOf(going, at);
            const one = kept.pulled.find((pulled) => pulled.source === source);
            return one === undefined ? undefined : downloadOf(kept, one);
        };
        const said = await read();
        if (pulls === undefined || said === undefined || said.stays !== undefined) {
            return said;
        }
        const unused = async () => isFree(await keptOf(going, at), source);
        if (await pulls.free(going, source, unused)) {
            return said;
        }
        const now = await read();
        return now && { ...now, stays: now.stays ?? unfreed };
    } catch {
        return { stays: unfreed };
    }
}

// value: what the delete of each image named does to the copy downloaded for it, by the name of the image; one that has
// no copy here has none.
export async function downloadsOf(
    context: Context,
    at: Using,
    names: readonly string[],
): Promise<ReadonlyMap<string, Download>> {
    const kept = await keptOf(context, at);
    const downloads = new Map<string, Download>();
    for (const { document: record, key } of kept.entries) {
        const one = kept.pulled.find((pulled) => pulled.source === record.source);
        if (one !== undefined && key === record.name && names.includes(key)) {
            downloads.set(key, downloadOf(kept, one, key));
        }
    }
    return downloads;
}

// value: the same in words, for the question of one delete; empty when there is no copy, or when nobody can tell.
export async function downloadSaid(context: Context, at: Using, name: string): Promise<string> {
    const all = await downloadsOf(context, at, [name]).catch(() => undefined);
    const download = all?.get(name);
    return download === undefined ? '' : toldOf(download);
}
