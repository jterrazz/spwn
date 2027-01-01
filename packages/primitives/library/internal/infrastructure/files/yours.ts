import type { Context } from '@spwn/core/kernel/confirmation/context';
import { isAbsolute, join } from 'node:path';

import type { Filesystem, Folder } from '../../../contract/ports.ts';
import type { Yours as Owned } from '../../application/gateway/gateways.ts';
import { Doored } from './doored.ts';
import { opened, Placed } from './placed.ts';

// value: the owner's own files, in the folder of his project.
export class Yours extends Placed implements Owned {
    readonly #open: (path: string) => Promise<Folder>;
    readonly #root: string;

    constructor(given: {
        readonly files: Folder;
        readonly open: (path: string) => Promise<Folder>;
        readonly root: string;
    }) {
        super(given.files, given.root);
        this.#open = given.open;
        this.#root = given.root;
    }

    // invariant: a folder he names is relative to the folder of his project, and a link inside it is refused.
    readonly folder = async (_context: Context, path: string): Promise<Filesystem> =>
        new Doored(await opened(this.#open, isAbsolute(path) ? path : join(this.#root, path)));
}
