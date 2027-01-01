import { declare, kept, open } from '../../../../kernel/record/record.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import { errTaken, sourceDocument } from '../../contract/sources.ts';
import type { Opened, Source, Sources } from '../../contract/sources.ts';

// value: the store of the shared sources, one row per source, keyed by its name. Only the owner can follow one again,
// so a reset never reaches it.
export const followed = declare('sources.followed', kept, sourceDocument);

type Row = {
    readonly address?: string | undefined;
    readonly commit?: string | undefined;
    readonly folder?: string | undefined;
    readonly given?: string | undefined;
    readonly name: string;
    readonly path?: string | undefined;
};

const encoder = new TextEncoder();

// value: a source as its record is written, its folder left out when it has none.
function written(source: Source): Uint8Array {
    const { kind } = sourceDocument;
    const { name } = source;
    if ('path' in source) {
        const { given, path } = source;
        return encoder.encode(
            JSON.stringify(given === true ? { kind, name, given: path } : { kind, name, path }),
        );
    }
    const { address, commit, folder = '' } = source;
    const below = folder === '' ? {} : { folder };
    return encoder.encode(JSON.stringify({ kind, name, address, ...below, commit }));
}

// value: a source as its record reads: the document holds one of the two, or was refused.
function sourceOf(read: Row): Source {
    const { address, commit, folder, given, name, path } = read;
    if (path !== undefined) {
        return { name, path };
    }
    if (given !== undefined) {
        return { given: true, name, path: given };
    }
    if (address === undefined || commit === undefined) {
        throw new Error(`the source ${name} stands nowhere`);
    }
    return { address, commit, ...(folder === undefined ? {} : { folder }), name };
}

// value: what ends a write that no longer has its row to change, so nothing is written.
const errSettled = new Error('the source no longer stands at the path it was given');

function isAt(source: Source, { path }: Opened): boolean {
    return 'path' in source && source.given === true && source.path === path;
}

const placeOf = (source: Source): string => ('path' in source ? source.path : source.address);

// invariant: the sources are kept in the memory of the engine, one record each: a listing that meets a damaged one
// fails with it rather than leave it out, and a source of a name that stands at another place is never written over,
// judged in the same step as the write.
export function openSources(shelf: Shelf): Sources {
    const book = open(followed, sourceDocument, shelf);
    return {
        follow: async (context, source, gone) => {
            await book.amend(context, source.name, (current, found) => {
                const at = found && current !== undefined ? placeOf(sourceOf(current)) : undefined;
                if (at !== undefined && at !== placeOf(source) && at !== gone) {
                    throw errTaken;
                }
                return written(source);
            });
        },
        forget: async (context, name) => {
            await book.delete(context, name);
        },
        get: async (context, name) => {
            const [read, found] = await book.get(context, name);
            return [read === undefined || !found ? undefined : sourceOf(read), found];
        },
        list: async (context) => {
            const [entries, damaged] = await book.list(context);
            const [first] = damaged;
            if (first !== undefined) {
                await book.get(context, first);
            }
            return entries.map((entry) => sourceOf(entry.document));
        },
        settle: async (context, source, real) => {
            try {
                await book.amend(context, source.name, (current, found) => {
                    if (!found || current === undefined || !isAt(sourceOf(current), source)) {
                        throw errSettled;
                    }
                    return written({ name: source.name, path: real });
                });
            } catch (error) {
                if (error !== errSettled) {
                    throw error;
                }
            }
        },
    };
}
