import type { Context } from '@spwn/core/kernel/confirmation/context';

import {
    errInvalid,
    errNoFile,
    errNoFolder,
    errNotExist,
    ForeignError,
} from '../../../contract/ports.ts';
import type { Filesystem, Folder, Held, Listed } from '../../../contract/ports.ts';
import { joined, validPath } from '../../domain/filesystem.ts';

// value: the most bytes a file of the Library is read at.
const most = 1_048_576;

// invariant: a path that is no path of the tree is refused before the door is asked.
function path(name: string): string {
    if (!validPath(name)) {
        throw errInvalid;
    }
    return name;
}

// value: a folder held by the door, read as a tree: a file is read through the door alone, so a link, a file of a
// second name or a path outside is refused and never read.
export class Doored implements Filesystem {
    readonly #folder: Folder;

    constructor(folder: Folder) {
        this.#folder = folder;
    }

    readonly read = async (context: Context, file: string): Promise<Uint8Array> => {
        const at = path(file);
        try {
            return await this.#folder.read(context, at, most);
        } catch (error) {
            throw error === errNoFile ? errNotExist : error;
        }
    };

    readonly list = async (context: Context, folder: string): Promise<readonly Listed[]> => {
        const at = path(folder);
        let names: readonly string[];
        try {
            names = await this.#folder.list(context, at);
        } catch (error) {
            throw error === errNoFolder ? errNotExist : error;
        }
        const listed: Listed[] = [];
        for (const name of names) {
            listed.push({ folder: await this.#isFolder(context, joined(at, name)), name });
        }
        return listed;
    };

    // value: a path is a file when the door reads it, nothing when the door finds no file there, and a folder when the
    // door lists it; anything else is what the read said.
    readonly stat = async (context: Context, at: string): Promise<Held> => {
        try {
            await this.read(context, at);
            return 'file';
        } catch (error) {
            if (
                error === errNotExist ||
                error === errInvalid ||
                !(await this.#isFolder(context, at))
            ) {
                throw error;
            }
            return 'folder';
        }
    };

    async #isFolder(context: Context, at: string): Promise<boolean> {
        try {
            await this.#folder.list(context, at);
            return true;
        } catch (error) {
            // invariant: a folder refused for who may write it is still a folder, so what reads it says that refusal.
            return error instanceof ForeignError && error.what === 'folder';
        }
    }
}
