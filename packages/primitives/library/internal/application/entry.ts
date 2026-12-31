import type { Context } from '@spwn/core/kernel/confirmation/context';

import { errNotExist } from '../../contract/ports.ts';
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

// invariant: an entry is read whole as its file and the folder beside it, each file through its source's tree: a
// folder that cannot be read, a link among them, fails the whole read, and nothing of it is answered. A file is
// answered as its bytes, and nothing of it ever runs; beside it, the commit a shared source's record holds, none for
// the owner's files and what ships.
export async function entryOf(
    sources: Sources,
    context: Context,
    written: string,
): Promise<readonly [files: ReadonlyMap<string, Uint8Array>, commit: string]> {
    const { entry, pinned, raw } = await found(sources, context, written);
    const { commit, tree } = pinned;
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
    return [files, commit];
}
