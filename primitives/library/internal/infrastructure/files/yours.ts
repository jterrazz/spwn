import type { Context } from '@spwn/core/kernel/confirmation/context';
import { isAbsolute, join } from 'node:path';

import { errExists as errHeld, errNoFolder, errNotExist } from '../../../contract/ports.ts';
import type { Filesystem, Folder, Laid } from '../../../contract/ports.ts';
import { errExists } from '../../application/gateway/gateways.ts';
import type { Yours as Owned } from '../../application/gateway/gateways.ts';
import { Doored } from './doored.ts';

// value: the owner's own files, in the folder of his project, read and written through the door: one folder per kind,
// one file per thing. Root is where his folder lies, which a file of his is shown at.
export class Yours implements Owned {
    readonly #files: Folder;
    readonly #open: (path: string) => Promise<Folder>;
    readonly #root: string;

    constructor(given: {
        readonly files: Folder;
        readonly open: (path: string) => Promise<Folder>;
        readonly root: string;
    }) {
        this.#files = given.files;
        this.#open = given.open;
        this.#root = given.root;
    }

    readonly tree = (): Filesystem => new Doored(this.#files);

    readonly where = (file: string): string => join(this.#root, file);

    // invariant: a folder he names is opened through the door, relative to the folder of his project; a link inside it
    // is refused, never followed.
    readonly folder = async (_context: Context, path: string): Promise<Filesystem> => {
        const at = isAbsolute(path) ? path : join(this.#root, path);
        try {
            return new Doored(await this.#open(at));
        } catch (error) {
            throw error === errNoFolder ? errNotExist : error;
        }
    };

    // invariant: the file is made, never opened: a path that holds anything, a file, a folder or a link, is errExists
    // and is left as it was, and the write stays inside his folder.
    readonly create = async (context: Context, file: string, text: Uint8Array): Promise<void> => {
        try {
            await this.#files.create(context, file, text);
        } catch (error) {
            throw error === errHeld ? errExists : error;
        }
    };

    readonly createEntry = async (context: Context, entry: Laid): Promise<void> => {
        try {
            await this.#files.createEntry(context, entry);
        } catch (error) {
            throw error === errHeld ? errExists : error;
        }
    };
}
