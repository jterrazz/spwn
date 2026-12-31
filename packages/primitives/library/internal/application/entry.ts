import type { Context } from '@spwn/core/kernel/confirmation/context';

import { errInvalid, errNotExist } from '../../contract/ports.ts';
import type { Filesystem } from '../../contract/ports.ts';
import { fileOf } from '../domain/layout.ts';
import type { Sources } from './gateway/gateways.ts';
import { found, readFailure } from './reading.ts';

async function walk(
    context: Context,
    tree: Filesystem,
    folder: string,
    files: Map<string, Uint8Array>,
): Promise<void> {
    for (const one of await tree.list(context, folder)) {
        const path = `${folder}/${one.name}`;
        if (one.folder) {
            await walk(context, tree, path, files);
        } else {
            files.set(path, await tree.read(context, path));
        }
    }
}

// value: the file of an entry alone, by its path in its source, and the commit a shared source's record holds, none for
// the owner's files and what ships: nothing of the folder beside it is read.
export async function manifestOf(
    sources: Sources,
    context: Context,
    written: string,
): Promise<readonly [files: ReadonlyMap<string, Uint8Array>, commit: string]> {
    const { entry, pinned, raw } = await found(sources, context, written);
    return [new Map([[fileOf(entry), raw]]), pinned.commit];
}

// invariant: one file of the folder beside an entry, by its path below that folder: that file alone is read, so what
// lies beside it and nothing asks for refuses nothing. A path that holds nothing, or that is no path below the folder,
// is none; a link, or a file too large to read, is refused by its name.
export async function besideOf(
    sources: Sources,
    context: Context,
    written: string,
    from: string,
): Promise<Uint8Array | undefined> {
    const { entry, pinned } = await found(sources, context, written);
    try {
        return await pinned.tree.read(context, `${entry.kind.folder}/${entry.base}/${from}`);
    } catch (error) {
        if (error === errNotExist || error === errInvalid) {
            return undefined;
        }
        throw readFailure({ name: written }, error);
    }
}

// invariant: an entry is read whole as its file and the folder beside it, each file through its source's tree: a
// folder that cannot be read, a link among them, fails the whole read, and nothing of it is answered. A file is
// answered as its bytes, and nothing of it ever runs.
export async function entryOf(
    sources: Sources,
    context: Context,
    written: string,
): Promise<ReadonlyMap<string, Uint8Array>> {
    const { entry, pinned, raw } = await found(sources, context, written);
    const { tree } = pinned;
    const files = new Map([[fileOf(entry), raw]]);
    const folder = `${entry.kind.folder}/${entry.base}`;
    const held = await tree.stat(context, folder).catch((error: unknown): 'nothing' => {
        if (error === errNotExist) {
            return 'nothing';
        }
        throw readFailure({ name: written }, error);
    });
    try {
        if (held === 'folder') {
            await walk(context, tree, folder, files);
        } else if (held === 'file') {
            files.set(folder, await tree.read(context, folder));
        }
    } catch (error) {
        throw readFailure({ name: written }, error);
    }
    return files;
}
