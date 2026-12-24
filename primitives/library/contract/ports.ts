import type { Context } from '@spwn/core/kernel/confirmation/context';

// value: an entry to make: its folder and the files in it by their paths below that folder, and the file beside the
// folder, none for an entry whose manifest is inside.
export type Laid = {
    readonly beside?: { readonly data: Uint8Array; readonly name: string };
    readonly files: ReadonlyMap<string, Uint8Array>;
    readonly folder: string;
};

// value: a folder the Library reads and writes below, as the program hands it: held by the door of the files of this
// computer, so a link is refused and never followed, and nothing outside it is reached.
export type Folder = {
    // invariant: a file is made where nothing stands, whole or not at all, in a folder made with its parents first; a
    // path that holds anything is errExists and is left as it was.
    readonly create: (context: Context, name: string, data: Uint8Array) => Promise<void>;
    // invariant: an entry of several files is made whole or not at all, its folder first and in one step, then the file
    // beside it; a path of the two that holds anything is errExists, and nothing the call made is left behind.
    readonly createEntry: (context: Context, entry: Laid) => Promise<void>;
    // value: the names right under a folder, sorted; errNoFolder when it is not there.
    readonly list: (context: Context, folder: string) => Promise<readonly string[]>;
    // value: the bytes of a file, at most `most`; errNoFile when it is not there.
    readonly read: (context: Context, name: string, most: number) => Promise<Uint8Array>;
};

export const errNoFolder = new Error('no folder there');
export const errNoFile = new Error('no file there');
export const errExists = new Error('the path already holds something');

// value: one name right under a folder of a tree, and whether it is a folder.
export type Listed = { readonly folder: boolean; readonly name: string };

// value: what a path of a tree holds: a file, or a folder.
export type Held = 'file' | 'folder';

// value: a tree of files as the Library reads a source, Go's `fs.FS`: every path is written with `/` from the tree's
// own root, `.` the root itself, and names nothing above it; a path that is not one is errInvalid, and one that holds
// nothing is errNotExist.
export type Filesystem = {
    // value: the names right under a folder, sorted, each with whether it is a folder.
    readonly list: (context: Context, folder: string) => Promise<readonly Listed[]>;
    // value: the bytes of a file.
    readonly read: (context: Context, file: string) => Promise<Uint8Array>;
    // value: what a path holds.
    readonly stat: (context: Context, path: string) => Promise<Held>;
};

export const errNotExist = new Error('file does not exist');
export const errInvalid = new Error('invalid argument');

// value: a shared source as the memory keeps it; `clone` is the absolute path of a clone the owner keeps, none for a
// repository copied into the program's own folder.
export type Kept = {
    readonly address: string;
    readonly clone?: string;
    readonly commit: string;
    readonly folder: string;
    readonly name: string;
};

// value: the shared sources this Mac follows, kept by the brick that composes the Library; the Library keeps no record
// itself.
export type Record = {
    // invariant: one of that name at another address is never written over, and is errTaken.
    readonly follow: (context: Context, source: Kept) => Promise<void>;
    readonly forget: (context: Context, name: string) => Promise<void>;
    readonly get: (context: Context, name: string) => Promise<readonly [Kept, boolean]>;
    readonly list: (context: Context) => Promise<readonly Kept[]>;
};

export const errTaken = new Error('a source of that name is followed at another address');

// value: git as the program hands it, each step one fixed command on a copy an absolute path names: a checkout leaves
// the copy holding the commit's files alone, and `status` answers every file that differs from the commit the copy
// stands at, changed, added or ignored.
export type Git = {
    readonly changed: (
        context: Context,
        copy: string,
        from: string,
        to: string,
    ) => Promise<readonly string[]>;
    readonly checkout: (context: Context, copy: string, commit: string) => Promise<void>;
    readonly clone: (context: Context, address: string, into: string) => Promise<void>;
    readonly fetch: (context: Context, address: string, copy: string) => Promise<string>;
    readonly head: (context: Context, copy: string) => Promise<string>;
    readonly status: (context: Context, copy: string) => Promise<readonly string[]>;
};

// value: one entry of a commit's tree: its mode, its kind, its object and its path.
export type Entry = {
    readonly mode: string;
    readonly object: string;
    readonly path: string;
    readonly type: string;
};

// value: git in a clone the owner keeps, as the program hands it: a typed program that reads git's object store alone
// and never fetches, checks out or writes; `head` is HEAD's whole hash, `origin` the address its origin is fetched
// from, `entries` a commit's tree below a folder, its clean path from the root or none for the whole tree, each entry
// by its path from the root, and `blob` one object's bytes, each object checked against its name. A clone that is a
// link, another user's, written by others, borrowing another's store or reading a configuration of its work tree is
// errForeign.
export type Clone = {
    readonly blob: (context: Context, clone: string, object: string) => Promise<Uint8Array>;
    readonly entries: (
        context: Context,
        clone: string,
        commit: string,
        folder: string,
    ) => Promise<readonly Entry[]>;
    readonly head: (context: Context, clone: string) => Promise<string>;
    readonly origin: (context: Context, clone: string) => Promise<string>;
};

export const errForeign = new Error(
    'the clone or its .git is a link, another user’s, or written by others',
);

// value: the failure of a run of git on a Mac that has none Spwn can use, its own being the stand-in that opens Apple's
// install window.
export const errNoGit = new Error('this Mac has no Git that Spwn can use');

// value: where the copies of the shared sources are kept, one folder each by its name: the absolute path git is
// handed, and each copy read through the door once it is laid.
export type Copies = {
    // value: the absolute path of the folder of the copies.
    readonly at: string;
    // value: one copy's folder, read through the door, opened on its absolute path; errNoFolder when it is not there.
    readonly open: (path: string) => Promise<Folder>;
};
