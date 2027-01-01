import type { Context } from '../../../kernel/confirmation/context.ts';
import type { FolderIdentity, Identity } from './local.ts';

// value: a file as it was read: whether it was there, and the sum of its bytes, which a write and a removal hold
// against what is there when they act. One whose end alone was read has no sum: it is held by its device and its number,
// so what grew since is still what was seen, and none of its bytes are read again.
export type Seen = { readonly file?: Identity; readonly sum: string; readonly there: boolean };

// value: a file read, its bytes, its bits of permission, 0755 at most, what was seen of it, and the user it belongs to, as the
// descriptor it was read through says.
export type Read = {
    readonly bytes: Uint8Array;
    readonly mode: number;
    readonly owner: number;
    readonly seen: Seen;
};

// value: the end of a file, and whether anything before it was left out.
export type Tail = Read & { readonly cut: boolean };

// value: a file carried in parts, never held whole: its bits of permission, 0755 at most, how many bytes it holds, and
// its bytes read each time they are asked, which fail at their end when the file changed since it was described.
export type Stream = {
    readonly mode: number;
    readonly parts: () => AsyncIterable<Uint8Array>;
    readonly size: number;
};

// value: what a write in parts puts at a name: its parts, the mode a new file takes, and what was seen of the file it
// replaces.
export type Pour = {
    readonly mode: number;
    readonly parts: AsyncIterable<Uint8Array>;
    readonly seen: Seen;
};

// value: what a write puts at a name: the bytes, the mode a new file takes, and what was seen of the file it replaces.
export type Put = { readonly data: Uint8Array; readonly mode: number; readonly seen: Seen };

// value: a copy to make beside a file: the name it takes, and the bytes it holds in place of the file's.
export type Twin = { readonly aside: string; readonly data: Uint8Array };

// value: how much an archive may hold: in all, in one entry, and in entries; zero or none is the default bound.
export type Bounds = {
    readonly entries?: number;
    readonly most?: number;
    readonly mostEach?: number;
    // value: the bits the folder that lands takes, 0755 at most and always all of its owner's; 0755 when it is not said.
    readonly folder?: number;
    // value: whether each file, and each folder the archive names, keeps the bits of permission it says, 0755 at most
    // and all of the owner's for a folder, rather than a file its right to run alone.
    readonly rights?: boolean;
};

// value: a regular file and its parent held open until release. A match also requires the
// absolute path supplied to an external program to still name this door's root.
export type HeldFile = {
    readonly matches: () => Promise<boolean>;
    readonly release: () => Promise<void>;
};

// invariant: the one door the files of a computer are read and written through, below one folder, its root. The root
// is the folder that was opened, held open and never reached by its path again: a root moved, replaced or swapped for
// a link since is still that folder, so nothing read or written ever leaves it. Every refusal is thrown as a failure
// of the system brick's modes.
//
// - `read`: a name is a clean path below the root, never absolute and never climbing; no link is followed on its way,
//   a file of a second name is refused, which may be outside the root, and a file past most bytes is refused without
//   being read whole.
// - `tail`: the last bytes of a file under the rules of `read`, most at most, whatever its length.
// - `write`: the file is replaced whole, or left as it was. It is refused when what is there is not what was seen,
//   when it has a second name, when it or its folder is not the owner's, when others can write its folder, and when
//   its folder is not there: a write makes no folder. A file kept keeps its mode; a new one takes mode.
// - `fileSize`: the length of a file under the rules of `read`, none of its bytes read.
// - `digest`: the sum of a file under the rules of `read`, none of its bytes kept, given up once the context is done.
// - `stream`: a file under the rules of `read`, described at once and its bytes read only as its parts are, 256 KiB at
//   most, so a big one waits for no sum and fills no memory. One that is another file, of another size or written since
//   it was described is `changed`, told after its last part.
// - `pour`: a write whose bytes come in parts, under the rules of `write`: when a part does not come, its refusal is
//   thrown and what is at the name is left as it was, with nothing beside it.
// - `remove`: a plain file is removed when what is there is what was seen, and nothing else is ever removed.
// - `list`: the names right under a folder, sorted, with `.` the root; every folder on its way and the folder itself
//   are opened with no link followed, and only by the name it has.
// - `make`, `private`: the folder is made with every folder on its way that is not there, each made or opened with no
//   link followed, closed to others (`private`: to everyone but the owner, mode 0700); one there is kept as it is.
// - `folderMode`: the bits of permission of a folder, reached as `list` reaches it.
// - `unpack`: the archive lands whole at `into`, a name nothing holds, or nothing lands.
// - `erase`: a discard, so a folder goes by one path under one rule; with an identity, a folder of another one is
//   `changed` and nothing goes.
// - `move`: no file is lost: every file is copied beside `to`, read back and held to its sum, landed in one rename
//   that never replaces, and only then taken from `from`, each file only while its bytes still sum to what landed;
//   `from` is reached only by the name it has, never by another case or form of it.
// - `exchange`: two names of one folder, each a file or a folder and neither a link, each reached only by the name it
//   has, trade places in one step.
// - `marks`: all a file of the owner's carries beside its text and its dates, one line each, as the door says it.
// - `twin`: a file is made at `aside`, a name of the same folder that nothing holds, in a folder of the owner's closed
//   to others. It is given all that `marks` says of the first, then the bytes, and is on the disk when this answers. No
//   program is started. What the system left out is not told: the marks of the two are the caller's to compare. A twin
//   that failed stays at its name, for the caller to remove.
// - `unlink`: a name is taken away as a link only when it is a link that holds the target, written as it is said.
// - `discard`: a folder is removed whole, or nothing of it is, judged before anything goes, and it leaves its name in
//   one rename before the first file goes; a link under it is removed and never followed.
//   With `opening`, for a folder Spwn made alone, a folder its owner may not write in is opened to them as it is emptied.
// - `under`: a name is under one of the folders when the deepest folder of its way that is there, or any folder above
//   it up to the system's root, is one of them, each known by its device and its number.
// - `identity`: the device and the number of a folder, and when it was made, reached as `list` reaches it.
// - `tighten`: a file of the owner's of one name keeps no permission past 0600, a folder of the owner's none past 0700;
//   a mode is only ever lowered, and nothing is written when there is nothing to lower. The name is reached as `read`
//   reaches it, judged with no link followed, opened with no link followed and held to what was judged by its device
//   and its number before its mode is set through that descriptor, so nothing but the name handed ever changes: a link,
//   the way through a link and a name not there are refused.
export type Opening = { readonly opening: boolean };

export type Files = {
    readonly digest: (context: Context, name: string, most: number) => Promise<string>;
    readonly discard: (context: Context, folder: string, how?: Opening) => Promise<void>;
    readonly erase: (context: Context, folder: string, identity?: FolderIdentity) => Promise<void>;
    readonly exchange: (context: Context, one: string, other: string) => Promise<void>;
    readonly nonce?: () => Uint8Array;
    readonly holdFile?: (context: Context, root: string, name: string) => Promise<HeldFile>;
    readonly fileStamp?: (context: Context, name: string) => Promise<string>;
    readonly fileSize?: (context: Context, name: string) => Promise<number>;
    // value: when a file was made, to the nanosecond, none where its disk does not say. A clone of the disk system keeps
    // the instant of the file it was cloned from; a copy, a start and a write do not change it.
    // value: when anything of the file last changed, its text, its name or its rights, in nanoseconds: the kernel alone
    // writes it. None where the system does not say it.
    readonly fileAltered?: (context: Context, name: string) => Promise<bigint | undefined>;
    readonly fileBorn?: (context: Context, name: string) => Promise<bigint | undefined>;
    readonly fileTakes?: (context: Context, name: string) => Promise<number | undefined>;
    readonly fileIdentity?: (context: Context, name: string) => Promise<Identity>;
    readonly marks?: (context: Context, name: string) => Promise<readonly string[]>;
    readonly twin?: (context: Context, name: string, put: Twin) => Promise<void>;
    readonly folderMode: (context: Context, folder: string) => Promise<number>;
    readonly identity: (context: Context, folder: string) => Promise<FolderIdentity>;
    readonly list: (context: Context, folder: string) => Promise<readonly string[]>;
    readonly make: (context: Context, folder: string) => Promise<void>;
    readonly move: (context: Context, from: string, to: string) => Promise<void>;
    readonly pour: (context: Context, name: string, put: Pour) => Promise<void>;
    readonly private: (context: Context, folder: string) => Promise<void>;
    readonly read: (context: Context, name: string, most: number) => Promise<Read>;
    readonly remove: (context: Context, name: string, seen: Seen) => Promise<void>;
    readonly stream: (context: Context, name: string, most: number) => Promise<Stream>;
    readonly tail: (context: Context, name: string, most: number) => Promise<Tail>;
    readonly tighten: (context: Context, name: string) => Promise<void>;
    readonly under: (
        context: Context,
        name: string,
        folders: readonly string[],
    ) => Promise<boolean>;
    readonly unlink: (context: Context, name: string, target: string) => Promise<void>;
    readonly unpack: (
        context: Context,
        archive: Uint8Array,
        into: string,
        bounds: Bounds,
    ) => Promise<void>;
    readonly write: (context: Context, name: string, put: Put) => Promise<void>;
};
