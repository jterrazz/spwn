import type { Context } from '@spwn/core/kernel/confirmation/context';
import { join } from 'node:path';

import { errExists as errHeld, errNoFolder, errNotExist } from '../../../contract/ports.ts';
import type { Filesystem, Folder, Folders, Laid } from '../../../contract/ports.ts';
import { errExists } from '../../application/gateway/gateways.ts';
import type { Place } from '../../application/gateway/gateways.ts';
import { Doored } from './doored.ts';

// value: a folder of this Mac, read and written through the door: one folder per kind, one file per thing. Root is
// where it lies, which a file of it is shown at.
export class Placed implements Place {
    readonly #files: Folder;
    readonly #root: string;

    constructor(files: Folder, root: string) {
        this.#files = files;
        this.#root = root;
    }

    readonly tree = (): Filesystem => new Doored(this.#files);

    readonly where = (file: string): string => join(this.#root, file);

    // invariant: a door that says nothing of the rights refuses at the write itself.
    readonly writable = async (context: Context, file: string): Promise<boolean> =>
        (await this.#files.writable?.(context, file)) ?? true;

    readonly written = async (context: Context, file: string): Promise<string | undefined> =>
        await this.#files.written?.(context, file);

    // invariant: the file is made, never opened: a path that holds anything, a file, a folder or a link, is errExists
    // and is left as it was, and the write stays inside the folder.
    readonly create = async (context: Context, file: string, text: Uint8Array): Promise<void> => {
        try {
            await this.#files.create(context, file, text);
        } catch (error) {
            throw error === errHeld ? errExists : error;
        }
    };

    readonly replace = async (
        context: Context,
        file: string,
        text: { readonly data: Uint8Array; readonly was: Uint8Array },
    ): Promise<void> => {
        await this.#files.replace(context, file, text);
    };

    readonly createEntry = async (context: Context, entry: Laid): Promise<void> => {
        try {
            await this.#files.createEntry(context, entry);
        } catch (error) {
            throw error === errHeld ? errExists : error;
        }
    };
}

// value: a folder opened through the door, one not there being errNotExist.
export async function opened(open: Folders['open'], path: string): Promise<Folder> {
    try {
        return await open(path);
    } catch (error) {
        throw error === errNoFolder ? errNotExist : error;
    }
}
