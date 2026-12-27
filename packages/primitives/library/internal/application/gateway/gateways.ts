import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Filesystem, Laid } from '../../../contract/ports.ts';
import type { Address } from '../../domain/address.ts';
import type { Fault, ListedEntry } from '../../domain/layout.ts';
import type { Titles } from '../../domain/titles.ts';

export const errExists = new Error('the path already holds something');
export const errTaken = new Error('a source of that name is followed at another address');
export const errUnreachable = new Error('the repository could not be reached or signed in to');

// value: the owner's own files, the source `yours`: read as a tree, and written only where nothing stands.
export type Yours = {
    // invariant: a file is created where nothing stands, whole or not at all, and an existing path of his is never
    // written, whatever it holds: that is errExists.
    readonly create: (context: Context, file: string, text: Uint8Array) => Promise<void>;
    // invariant: an entry of several files is made whole where nothing stands, or errExists and nothing of it is left.
    readonly createEntry: (context: Context, entry: Laid) => Promise<void>;
    // value: a folder he names, read as a source, the current folder for a relative one.
    readonly folder: (context: Context, path: string) => Promise<Filesystem>;
    readonly tree: () => Filesystem;
    // value: where a file of his lies, as he would open it.
    readonly where: (file: string) => string;
};

export const errMoved = new Error('the HEAD of the clone is not the commit its record holds');

// value: a shared source as it is followed: a clone the owner keeps by its absolute path, none for a copy.
export type Source = {
    readonly address: string;
    readonly clone?: string;
    readonly commit: string;
    readonly folder: string;
    readonly name: string;
};

// value: the shared sources this Mac follows, as the brick that keeps them answers them.
export type Followed = {
    // invariant: a source is written in one step with what the memory holds: one of that name at another address,
    // added meanwhile, is never written over (errTaken), and the same one is written as it is now.
    readonly follow: (context: Context, source: Source) => Promise<void>;
    readonly forget: (context: Context, name: string) => Promise<void>;
    readonly get: (context: Context, name: string) => Promise<readonly [Source, boolean]>;
    readonly list: (context: Context) => Promise<readonly Source[]>;
};

// value: the three sources a use case reads: the owner's own files, what ships with the program, and the shared
// sources this Mac follows, with their copies.
export type Sources = {
    readonly index: { entries?: Promise<readonly [readonly ListedEntry[], readonly Fault[]]> };
    readonly clones: Clones;
    readonly copies: Copies;
    readonly followed: Followed;
    readonly shipped: Filesystem;
    // value: the human names of what ships, none for a program that gives none.
    readonly titles?: Titles | undefined;
    readonly yours: Yours;
};

// value: the clones the owner keeps, each by its absolute path, read through git's objects alone: none is ever
// fetched, checked out or written. A clone that is a link, another user's or written by others is errForeign. What
// changed from a commit the clone no longer holds is every file of the commit it moved to.
export type Clones = {
    readonly changed: (
        context: Context,
        clone: string,
        from: string,
        to: string,
    ) => Promise<readonly string[]>;
    readonly head: (context: Context, clone: string) => Promise<string>;
    readonly origin: (context: Context, clone: string) => Promise<string>;
    // invariant: a clone is read only while its HEAD is the commit its record holds, errMoved otherwise, and only at
    // that commit, through its objects: the files laid in its folder are never read, and a link or a submodule in the
    // commit's tree fails the whole read.
    readonly tree: (
        context: Context,
        clone: string,
        folder: string,
        commit: string,
    ) => Promise<Filesystem>;
};

// value: the copies of the shared sources this Mac holds, each by the name it is followed under.
export type Copies = {
    readonly changed: (
        context: Context,
        name: string,
        from: string,
        to: string,
    ) => Promise<readonly string[]>;
    // invariant: git never asks anything at a terminal, reaches the address over https or ssh alone, and reads none of
    // the owner's configuration or hooks: the typed program of the door. A fetch that fails is errUnreachable, and the
    // copy is kept at the commit it stood at; its files are laid only once the new commit is whole in it, whatever a
    // run cut short left there, and the commit answered is the one the copy then stands at, holding its files alone.
    readonly fetch: (context: Context, name: string, address: Address) => Promise<string>;
    // invariant: a copy is read only while it stands at the commit its record holds, by its whole hash, and holds that
    // commit's files alone, as git says: a copy that stands anywhere else, or holds a file changed, added or ignored,
    // is refused, and none of its files is read.
    readonly tree: (
        context: Context,
        name: string,
        folder: string,
        commit: string,
    ) => Promise<Filesystem>;
};
