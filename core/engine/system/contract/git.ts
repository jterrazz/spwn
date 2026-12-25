import type { Context } from '../../../kernel/confirmation/context.ts';
import type { Files } from './files.ts';

// value: git, as a typed program of the door: each step one fixed command, never a shell, and none of the owner's
// configuration, attributes, hooks or prompts. A copy is a folder a path from the root names; an address is reached
// over https or ssh alone, and one that may hold a secret is refused. A clone leaves a copy whose files are not yet laid, and nothing is laid until `checkout`; a
// fetch takes the newest commit of the address's default branch into the copy and answers it, the files of the copy
// left as they were; a checkout lays the files of a commit in the copy and leaves it holding those alone, whatever it
// held, a run of git cut short included; `status` answers every file of the copy that differs from the commit it
// stands at, changed, added or ignored, none when it holds that commit alone; `changed` answers the files that differ
// between two commits of the copy, by their path in the repository, sorted.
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

// value: one entry of a commit's tree, a file, a link or a submodule: its mode, its kind, its object and its path in the
// repository.
export type Entry = {
    readonly mode: string;
    readonly object: string;
    readonly path: string;
    readonly type: string;
};

// value: a clone the owner keeps, as a typed program of the door that reads it: git's object store alone, its own and
// no other's, by three verbs and no other, `rev-parse`, `cat-file` and `config`, with no transport, nothing that
// writes, no filter of the clone's run and no replacement of an object read. A clone is the absolute path of a work
// tree whose `.git` is a folder; `head` answers the whole hash of the commit HEAD names, `origin` the address its own
// configuration file says its origin is fetched from, `entries` every entry of a commit's tree below a folder, its
// path from the root, none for the whole tree, read down from the commit in one run, each by its path from the root,
// and `blob` the bytes of one object; every object read is checked against its name, so nothing is answered that the
// commit's name does not seal. The files of its work tree are never read, so how many differ from HEAD is not counted.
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

// value: what stands at a path, read with no link followed: its kind, its permissions and the user it belongs to.
export type Standing = {
    readonly kind: 'file' | 'folder' | 'link' | 'other' | 'socket';
    readonly mode: number;
    readonly uid: number;
};

// value: the mark of what stands at a path, which changes when it is written, replaced or taken away; none when nothing
// stands there. It is read with no program.
export type Marked = (path: string) => Promise<string | undefined>;

// value: how a clone is judged before git is run in it: what stands at a path with no link followed, none when
// nothing does, the path a path names with every link followed, none when nothing stands there, the user the engine
// runs as, and the folders of the program, which no clone lies under by either path. With them, where they are handed,
// the words of a small file, and the mark of a path that did not change of late, none for one that did or that is a
// link: a commit asked of git is kept for a look while they stay the same, and with neither it is asked each time.
export type Judge = {
    readonly real: (path: string) => Promise<string | undefined>;
    readonly refused: readonly string[];
    readonly settled?: Marked;
    readonly stand: (path: string) => Promise<Standing | undefined>;
    readonly text?: (path: string) => Promise<string | undefined>;
    readonly uid: number;
};

// value: the files below the folder of the copies, as git's typed program needs them: the lock a run of git cut short
// left in a copy, read and taken away.
export type Locks = Pick<Files, 'read' | 'remove'>;

// value: the folder of the copies: its path from the root, which git never climbs into to find a repository, and the
// files below it.
export type Copies = { readonly at: string; readonly locks: Locks };
