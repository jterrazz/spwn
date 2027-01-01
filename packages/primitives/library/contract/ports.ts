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
    // invariant: the text of a file is replaced by one swap of names, only while it reads `was`: errMeanwhile otherwise,
    // and then whoever wrote it meanwhile keeps his text at that name. All it carries stays, its rights, its owner, its
    // access list, its flags and its attributes, or it is a ForeignError and the file is as it was. No link is followed.
    readonly replace: (
        context: Context,
        name: string,
        text: { readonly data: Uint8Array; readonly was: Uint8Array },
    ) => Promise<void>;
    // value: whether its owner may write a file and the folder it is in; none for a folder whose door does not say it.
    readonly writable?: (context: Context, name: string) => Promise<boolean>;
    // value: when a file was last written, as an ISO date; none for a folder whose door does not say it.
    readonly written?: (context: Context, name: string) => Promise<string>;
};

export const errNoFolder = new Error('no folder there');
export const errNoFile = new Error('no file there');
export const errExists = new Error('the path already holds something');
export const errMeanwhile = new Error('the file was changed meanwhile');

// value: one name right under a folder of a tree, and whether it is a folder.
export type Listed = { readonly folder: boolean; readonly name: string };

// value: what a path of a tree holds: a file, or a folder.
export type Held = 'file' | 'folder';

// value: a tree of files as the Library reads a source: every path is written with `/` from the tree's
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

// value: a shared source as the memory keeps it: the repository at an address, copied into the program's own folder at
// one commit.
export type Shared = {
    readonly address: string;
    readonly commit: string;
    readonly folder: string;
    readonly name: string;
};

// value: a folder of this Mac the owner opened as a source, by its real path, read as it is on disk.
export type Opened = { readonly name: string; readonly path: string };

export type Kept = Opened | Shared;

// value: the shared sources this Mac follows, kept by the brick that composes the Library; the Library keeps no record
// itself.
export type Record = {
    // invariant: one of that name at another place is never written over, and is errTaken, but for the folder at `gone`,
    // which the caller saw no longer stands.
    readonly follow: (context: Context, source: Kept, gone?: string) => Promise<void>;
    readonly forget: (context: Context, name: string) => Promise<void>;
    readonly get: (context: Context, name: string) => Promise<readonly [Kept | undefined, boolean]>;
    readonly list: (context: Context) => Promise<readonly Kept[]>;
};

export const errTaken = new Error('a source of that name stands at another place');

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

// value: why a folder of this Mac, or a file in it, is not read or written: it is a link, another user's or written by
// others, or it no longer stands where it was opened. The words name its path.
export class ForeignError extends Error {
    override readonly name = 'ForeignError';
    // value: what is refused: a `folder` itself; a folder `closed` to every source, the root of the disk, the home
    // itself or the data of Spwn; a path that `moved`, a link or no folder where a folder was opened, or one that now
    // leads elsewhere; a `link` in a folder; or a `part`, a file. Or why a file is not written: its `disk` cannot trade two
    // names; the disk is `full`; something it carries cannot be `kept`; or it is `locked`. Or it was written, and two texts
    // stand `crossed`, one at the name and one hidden beside it.
    readonly what:
        | 'closed'
        | 'crossed'
        | 'disk'
        | 'folder'
        | 'full'
        | 'kept'
        | 'link'
        | 'locked'
        | 'moved'
        | 'part';

    constructor(says: string, what: ForeignError['what'] = 'part') {
        super(says);
        this.what = what;
    }
}

// value: the folders of this Mac the owner opens as sources, as the program hands them.
export type Folders = {
    // invariant: a folder opened is judged at each open and at each read: it stands at the path it was opened at, and it
    // and every folder and file read in it is its owner's and written by no one else, ForeignError otherwise;
    // errNoFolder when it is not there.
    readonly open: (path: string) => Promise<Folder>;
    // value: the real absolute path of a folder he names; a link itself, and a folder that is never a source, is a
    // ForeignError.
    readonly real: (path: string) => Promise<string>;
};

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
