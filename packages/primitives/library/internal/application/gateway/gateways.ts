import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Filesystem, Folder, Laid, Opened, Shared } from '../../../contract/ports.ts';
import type { Address } from '../../domain/address.ts';
import type { Parts } from '../../domain/composed.ts';
import type { Fault, ListedEntry } from '../../domain/layout.ts';
import type { Titles } from '../../domain/titles.ts';

export const errExists = new Error('the path already holds something');
export const errTaken = new Error('a source of that name stands at another place');
export const errUnreachable = new Error('the repository could not be reached or signed in to');

// value: a folder of this Mac the Library reads as a tree and writes: the owner's own files, or a folder he opened.
export type Place = {
    // invariant: a file is created where nothing stands, whole or not at all, and an existing path of his is never
    // written, whatever it holds: that is errExists.
    readonly create: (context: Context, file: string, text: Uint8Array) => Promise<void>;
    // invariant: an entry of several files is made whole where nothing stands, or errExists and nothing of it is left.
    readonly createEntry: (context: Context, entry: Laid) => Promise<void>;
    // invariant: a file is replaced only while it reads as it was read, errMeanwhile otherwise.
    readonly replace: Folder['replace'];
    readonly tree: () => Filesystem;
    // value: whether its owner may write a file of it, as its rights and those of its folder say; he may
    // when its door does not say it.
    readonly writable?: (context: Context, file: string) => Promise<boolean>;
    // value: where a file of it lies, as he would open it.
    readonly where: (file: string) => string;
    // value: when a file of it was last written, as an ISO date; none when its door does not say it.
    readonly written: (context: Context, file: string) => Promise<string | undefined>;
};

// value: the owner's own files, the source `yours`.
export type Yours = Place & {
    // value: a folder he names, read as a source, the current folder for a relative one.
    readonly folder: (context: Context, path: string) => Promise<Filesystem>;
};

// value: the folders of this Mac he opens: `place` is one at the path it was opened at, errNotExist when it is not
// there; `real` the real path of one he names. Both refuse a folder as the port of the program does.
export type Folders = {
    readonly place: (path: string) => Promise<Place>;
    readonly real: (path: string) => Promise<string>;
};

// value: a source this Mac follows: a folder he opened, or a repository copied from an address.
export type Source = Opened | Shared;

// value: the shared sources this Mac follows, as the brick that keeps them answers them.
export type Followed = {
    // invariant: a source is written in one step with what the memory holds: one of that name at another place, added
    // meanwhile, is never written over (errTaken) but for the folder at `gone`, and the same one is written as it is now.
    readonly follow: (context: Context, source: Source, gone?: string) => Promise<void>;
    readonly forget: (context: Context, name: string) => Promise<void>;
    readonly get: (
        context: Context,
        name: string,
    ) => Promise<readonly [Source | undefined, boolean]>;
    readonly list: (context: Context) => Promise<readonly Source[]>;
};

// value: the names of the machines that follow a file of a source, by its name.
export type Followers = (context: Context, source: string) => Promise<readonly string[]>;

// value: the machines of this Mac that follow a file, each with the file as it was named to it, or said to be unread when
// nobody can tell the one it follows.
export type Following = (
    context: Context,
) => Promise<
    readonly { readonly file: string; readonly machine: string; readonly unread?: true }[]
>;

// value: a Machinefile as the brick that plans one reads it, no machine asked: what gives each key once its parents are
// resolved, its document as JSON, or why it or a parent cannot be read; every file it reaches, by its name; and why it is
// refused, each in one sentence, with the name it is refused for when that is one nothing holds (`absent`). `parts` reads
// what it is made of.
export type Verdict = {
    readonly absent?: string;
    readonly given?: ReadonlyMap<string, { readonly document: string; readonly file: string }>;
    readonly parts?: () => Promise<Parts>;
    readonly reached: readonly string[];
    readonly refused: readonly string[];
    readonly unread?: string;
};
export type Judge = (context: Context, file: string) => Promise<Verdict>;

// value: the sources a use case reads: the owner's own files, what ships with the program, and the sources this Mac
// follows, the folders he opened and the copies of the repositories.
export type Sources = {
    readonly index: { entries?: Promise<readonly [readonly ListedEntry[], readonly Fault[]]> };
    readonly copies: Copies;
    readonly folders: Folders;
    readonly followed: Followed;
    readonly followers?: Followers | undefined;
    readonly following?: Following | undefined;
    // invariant: with no judge, a file a Machinefile reaches is never changed.
    readonly judge?: Judge | undefined;
    readonly shipped: Filesystem;
    // value: the human names of what ships, none for a program that gives none.
    readonly titles?: Titles | undefined;
    // value: the last file made or being made, whether it was or not, after which the next is.
    readonly turn: { last?: Promise<unknown> };
    readonly yours: Yours;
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
