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

// value: what stands at a path, read with no link followed: its kind, its permissions, the user it belongs to, how many
// bytes it holds and when it was last written, in milliseconds.
export type Standing = {
    readonly kind: 'file' | 'folder' | 'link' | 'other' | 'socket';
    readonly mode: number;
    readonly mtime: number;
    readonly size: number;
    readonly uid: number;
};

// value: the mark of what stands at a path, which changes when it is written, replaced or taken away; none when nothing
// stands there. It is read with no program.
export type Marked = (path: string) => Promise<string | undefined>;

// value: how a folder of the owner is judged before it is read: what stands at a path with no link followed, none when
// nothing does; the path a path names with every link followed, none when nothing stands there; the names right under a
// folder, none when it cannot be read; and the user the engine runs as. It starts no program.
export type Judge = {
    readonly names: (path: string) => Promise<readonly string[] | undefined>;
    readonly real: (path: string) => Promise<string | undefined>;
    readonly stand: (path: string) => Promise<Standing | undefined>;
    readonly uid: number;
};

// value: the files below the folder of the copies, as git's typed program needs them: the lock a run of git cut short
// left in a copy, read and taken away.
export type Locks = Pick<Files, 'read' | 'remove'>;

// value: the folder of the copies: its path from the root, which git never climbs into to find a repository, and the
// files below it.
export type Copies = { readonly at: string; readonly locks: Locks };
