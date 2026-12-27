import { besideOf } from '@spwn/core/kernel/call/beside';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { basename, dirname, join, normalize } from 'node:path';

import { errNoFolder, errNoGit, errNotExist } from '../../../contract/ports.ts';
import type { Filesystem, Folder, Git, Copies as Kept } from '../../../contract/ports.ts';
import { errUnreachable } from '../../application/gateway/gateways.ts';
import type { Copies as Held } from '../../application/gateway/gateways.ts';
import type { Address } from '../../domain/address.ts';
import { clean, sub } from '../../domain/filesystem.ts';

// value: the failure of a name that would lay a copy anywhere but in its own folder right under the folder of the
// copies.
const errOutside = new Error('a copy lies in its own folder, right under the folder of the copies');

// value: the failure of a copy that does not stand at the commit asked of it, by its whole hash.
const errElsewhere = new Error('the copy does not stand at the commit its record holds');

// value: the failure of a copy that holds a file its commit does not: one changed, added or ignored, or a tree a run
// of git cut short left mixed.
const errTouched = new Error('the copy holds files the commit its record holds does not');

// value: a commit named by its whole hash, git's name of that commit and of the files it holds.
const whole = /^[0-9a-f]{40,64}$/u;

function words(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function unreached(error: unknown): unknown {
    if (error === errNoGit) {
        return error;
    }
    return new Error(`${errUnreachable.message}: ${words(error)}`, { cause: error });
}

// value: a folder written at its shortest.
function cleaned(folder: string): string {
    const held = normalize(folder);
    return held.length > 1 && held.endsWith('/') ? held.slice(0, -1) : held;
}

// value: the copies of the shared sources, one folder each under the folder of the copies, made and moved by git and
// read through the door, as the composition hands a folder to be read.
export class Copies implements Held {
    readonly #copies: Kept;
    readonly #git: Git;
    readonly #read: (folder: Folder) => Filesystem;

    constructor(given: {
        readonly copies: Kept;
        readonly git: Git;
        readonly read: (folder: Folder) => Filesystem;
    }) {
        this.#copies = given.copies;
        this.#git = given.git;
        this.#read = given.read;
    }

    // invariant: a copy is cloned once, then fetched from the address it is followed at, and its files are laid only
    // once the commit is whole in it: a fetch that fails is errUnreachable, and the copy stays at the commit it stood
    // at. The commit answered is a whole hash and the one the copy stands at once laid, holding its files alone, or the
    // fetch fails. The network is waited for beside the other acts, and the files are laid once the act holds its keys
    // again, so none reads a copy half laid.
    readonly fetch = async (context: Context, name: string, address: Address): Promise<string> => {
        const copy = this.#at(name);
        const commit = await besideOf(context)(
            async () => await this.#fetched(context, address, copy),
        );
        if (!whole.test(commit)) {
            throw errElsewhere;
        }
        await this.#git.checkout(context, copy, commit);
        await this.#standing(context, copy, commit);
        return commit;
    };

    readonly changed = async (
        context: Context,
        name: string,
        from: string,
        to: string,
    ): Promise<readonly string[]> => {
        if (from === to) {
            return [];
        }
        return await this.#git.changed(context, this.#at(name), from, to);
    };

    // invariant: a copy is read through the door below its own folder, and only while it stands at the commit its
    // record holds, by its whole hash, and git says it holds that commit's files alone: a link inside it, to a file
    // outside or in, is refused and never read, and a copy that stands anywhere else, or holds a file changed, added or
    // ignored, is refused before any of its files is.
    readonly tree = async (
        context: Context,
        name: string,
        folder: string,
        commit: string,
    ): Promise<Filesystem> => {
        const copy = this.#at(name);
        let opened: Folder;
        try {
            opened = await this.#copies.open(copy);
        } catch (error) {
            throw error === errNoFolder ? errNotExist : error;
        }
        await this.#standing(context, copy, commit);
        const tree = this.#read(opened);
        return folder === '' ? tree : sub(tree, clean(folder));
    };

    // invariant: a copy lies in its own folder right under the folder of the copies, and nowhere else: a name that would
    // reach another folder, `..`, `.`, a separator, is refused before git or the door is reached.
    #at(name: string): string {
        const copy = join(this.#copies.at, name);
        if (name === '' || basename(copy) !== name || dirname(copy) !== cleaned(this.#copies.at)) {
            throw new Error(`${name}: ${errOutside.message}`, { cause: errOutside });
        }
        return copy;
    }

    async #fetched(context: Context, address: Address, copy: string): Promise<string> {
        try {
            await this.#copies.open(copy);
        } catch (error) {
            if (error !== errNoFolder) {
                throw error;
            }
            await this.#git.clone(context, address, copy).catch((error_: unknown) => {
                throw unreached(error_);
            });
        }
        return await this.#git.fetch(context, address, copy).catch((error: unknown) => {
            throw unreached(error);
        });
    }

    async #standing(context: Context, copy: string, commit: string): Promise<void> {
        if (!whole.test(commit) || (await this.#git.head(context, copy)) !== commit) {
            throw errElsewhere;
        }
        const touched = await this.#git.status(context, copy);
        if (touched.length > 0) {
            throw errTouched;
        }
    }
}
