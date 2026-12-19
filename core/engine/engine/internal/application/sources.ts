import { declare, kept, open } from '../../../../kernel/record/record.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import { errTaken, sourceDocument } from '../../contract/sources.ts';
import type { Source, Sources } from '../../contract/sources.ts';

// value: the store of the shared sources, one row per source, keyed by its name. Only the owner can follow one again,
// so a reset never reaches it.
export const followed = declare('sources.followed', kept, sourceDocument);

const encoder = new TextEncoder();

// value: a source written as the oracle writes it, its folder left out when it has none.
function written(source: Source): Uint8Array {
    return encoder.encode(
        JSON.stringify({
            kind: sourceDocument.kind,
            name: source.name,
            address: source.address,
            ...(source.folder === undefined || source.folder === ''
                ? {}
                : { folder: source.folder }),
            commit: source.commit,
            ...(source.clone === undefined || source.clone === '' ? {} : { clone: source.clone }),
        }),
    );
}

// invariant: the shared sources are kept in the memory of the engine, one record each: a listing that meets a damaged
// one fails with it rather than leave it out, and a source of a name followed at another address is never written
// over, judged in the same step as the write.
export function openSources(shelf: Shelf): Sources {
    const book = open(followed, sourceDocument, shelf);
    return {
        follow: async (context, source) => {
            await book.amend(context, source.name, (current, found) => {
                if (found && current?.address !== source.address) {
                    throw errTaken;
                }
                return written(source);
            });
        },
        forget: async (context, name) => {
            await book.delete(context, name);
        },
        get: async (context, name) => await book.get(context, name),
        list: async (context) => {
            const [entries, damaged] = await book.list(context);
            const [first] = damaged;
            if (first !== undefined) {
                await book.get(context, first);
            }
            return entries.map((entry) => entry.document);
        },
    };
}
