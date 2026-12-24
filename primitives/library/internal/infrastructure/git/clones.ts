import { byBytes } from '@spwn/core/kernel/call/json';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { errForeign, errInvalid, errNotExist } from '../../../contract/ports.ts';
import type { Clone, Entry, Filesystem, Held, Listed } from '../../../contract/ports.ts';
import { errMoved } from '../../application/gateway/gateways.ts';
import type { Clones as Read } from '../../application/gateway/gateways.ts';
import { clean, sub, validPath } from '../../domain/filesystem.ts';

// value: the failure of a commit whose tree holds a link or a submodule: the whole read fails, as a link does.
const errLinked = new Error('the commit holds a link or a submodule, and no file of it is read');

// value: the failure of a file past the most bytes a file of the Library is read at.
const errLarge = new Error('a file of the Library is past the most bytes it is read at');

// value: the most bytes a file of the Library is read at.
const most = 1_048_576;

// value: the modes of a commit's tree that are no file: a link, and a submodule's commit.
const refused = new Set(['120000', '160000']);

// value: each file of a commit by its path, as its mode and its object.
function said(entries: readonly Entry[]): ReadonlyMap<string, string> {
    return new Map(entries.map((entry) => [entry.path, `${entry.mode} ${entry.object}`]));
}

function path(name: string): string {
    if (!validPath(name)) {
        throw errInvalid;
    }
    return name;
}

// value: the folders a commit's files lie in, each path of a folder, the root `.` among them.
function foldersOf(files: ReadonlyMap<string, Entry>): ReadonlySet<string> {
    const folders = new Set(['.']);
    for (const file of files.keys()) {
        const steps = file.split('/');
        for (let at = 1; at < steps.length; at += 1) {
            folders.add(steps.slice(0, at).join('/'));
        }
    }
    return folders;
}

// value: a commit's tree read as a tree of the Library, through the clone's objects alone: a file is read as the
// bytes its object holds, and nothing laid in the clone's folder is ever opened.
function treeOf(
    files: ReadonlyMap<string, Entry>,
    blob: (entry: Entry) => Promise<Uint8Array>,
): Filesystem {
    const folders = foldersOf(files);
    return {
        list: async (_context, folder) => {
            const at = path(folder);
            if (!folders.has(at)) {
                throw errNotExist;
            }
            const names = new Map<string, boolean>();
            for (const one of [...files.keys(), ...folders]) {
                const parent = one.includes('/') ? one.slice(0, one.lastIndexOf('/')) : '.';
                if (one !== '.' && parent === at) {
                    names.set(one.slice(one.lastIndexOf('/') + 1), folders.has(one));
                }
            }
            const listed: Listed[] = [...names].map(([name, isFolder]) => ({
                folder: isFolder,
                name,
            }));
            return await Promise.resolve(
                listed.toSorted((left, right) => byBytes(left.name, right.name)),
            );
        },
        read: async (_context, file) => {
            const entry = files.get(path(file));
            if (entry === undefined) {
                throw errNotExist;
            }
            const bytes = await blob(entry);
            if (bytes.length > most) {
                throw errLarge;
            }
            return bytes;
        },
        stat: async (_context, at): Promise<Held> => {
            const named = path(at);
            if (files.has(named)) {
                return await Promise.resolve('file');
            }
            if (folders.has(named)) {
                return await Promise.resolve('folder');
            }
            throw errNotExist;
        },
    };
}

// value: the clones the owner keeps, read through the typed program of git the program hands, which reads git's
// objects alone and never fetches, checks out or writes.
export class Clones implements Read {
    readonly #clone: Clone;

    constructor(clone: Clone) {
        this.#clone = clone;
    }

    readonly head = async (context: Context, clone: string): Promise<string> =>
        await this.#clone.head(context, clone);

    readonly origin = async (context: Context, clone: string): Promise<string> =>
        await this.#clone.origin(context, clone);

    // invariant: the files that differ between two commits of a clone, by their path in the repository, sorted: added,
    // removed, or holding another object or mode; a commit the clone no longer holds, gone after a rebase and a prune,
    // holds no file, so every file of the new commit differs, and a clone refused as another user's stays refused.
    readonly changed = async (
        context: Context,
        clone: string,
        from: string,
        to: string,
    ): Promise<readonly string[]> => {
        if (from === to) {
            return [];
        }
        const after = said(await this.#clone.entries(context, clone, to, ''));
        const entries = await this.#clone
            .entries(context, clone, from, '')
            .catch((error: unknown) => {
                if (error === errForeign) {
                    throw error;
                }
                return [];
            });
        const before = said(entries);
        const paths = new Set([...before.keys(), ...after.keys()]);
        return [...paths].filter((one) => before.get(one) !== after.get(one)).toSorted(byBytes);
    };

    // invariant: a clone is read only while its HEAD is the commit its record holds, errMoved otherwise, and only at
    // that commit, through its objects, below the source's folder alone, a folder that climbs refused before git runs;
    // a folder whose tree holds a link or a submodule fails the whole read.
    readonly tree = async (
        context: Context,
        clone: string,
        folder: string,
        commit: string,
    ): Promise<Filesystem> => {
        const below = folder === '' ? '.' : clean(folder);
        if (!validPath(below)) {
            throw errInvalid;
        }
        if ((await this.#clone.head(context, clone)) !== commit) {
            throw errMoved;
        }
        const entries = await this.#clone.entries(
            context,
            clone,
            commit,
            below === '.' ? '' : below,
        );
        if (entries.some((entry) => refused.has(entry.mode) || entry.type !== 'blob')) {
            throw errLinked;
        }
        const files = new Map(entries.map((entry) => [entry.path, entry]));
        const tree = treeOf(
            files,
            async (entry) => await this.#clone.blob(context, clone, entry.object),
        );
        return sub(tree, below);
    };
}
