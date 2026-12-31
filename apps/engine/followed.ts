import { errTaken as engineTaken } from '@spwn/core/engine/engine';
import type { Opened, Source, Sources } from '@spwn/core/engine/engine';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { errTaken } from '@spwn/primitives/library';
import type { Folders, Kept, Record } from '@spwn/primitives/library';

// value: a source the engine keeps, as the Library reads it: the folder read in a repository is empty for its root.
function keptOf(source: Source): Kept {
    return 'path' in source ? source : { ...source, folder: source.folder ?? '' };
}

function sourceOf(kept: Kept): Source {
    if ('path' in kept) {
        return kept;
    }
    const { folder, ...rest } = kept;
    return { ...rest, ...(folder === '' ? {} : { folder }) };
}

// invariant: a folder still at the path v0.2.0 was given has its links followed once, as v0.2.0 followed them, and its
// real path takes that path's place in the record: from then on, as for any folder he opened, a path that leads
// elsewhere is refused. One that cannot be reached is answered as it is, and is settled when it comes back.
async function settledOf(
    sources: Sources,
    folders: Folders,
    context: Context,
    source: Opened,
): Promise<Kept> {
    const { name, path } = source;
    let real: string;
    try {
        real = await folders.real(path);
    } catch {
        return { name, path };
    }
    await sources.settle(context, source, real);
    return { name, path: real };
}

// value: the record of the sources the engine keeps, in the Library's words.
export function recordOf(sources: Sources, folders: Folders): Record {
    const read = async (context: Context, source: Source): Promise<Kept> =>
        'path' in source && source.given === true
            ? await settledOf(sources, folders, context, source)
            : keptOf(source);
    return {
        follow: async (context, source, gone) => {
            try {
                await sources.follow(context, sourceOf(source), gone);
            } catch (error) {
                throw error === engineTaken ? errTaken : error;
            }
        },
        forget: async (context, name) => {
            await sources.forget(context, name);
        },
        get: async (context, name) => {
            const [source, found] = await sources.get(context, name);
            return [source === undefined ? undefined : await read(context, source), found];
        },
        list: async (context) => {
            const sourced = await sources.list(context);
            return await Promise.all(sourced.map(async (source) => await read(context, source)));
        },
    };
}
