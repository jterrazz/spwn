import type { Context } from '../../../kernel/confirmation/context.ts';
import type { Files } from './files.ts';

// value: git, as a typed program of the door: each step one fixed command, never a shell, and none of the owner's
// configuration, attributes, hooks or prompts. A copy is a folder a path from the root names; an address is reached
// over https or ssh alone. A clone leaves a copy whose files are not yet laid, and nothing is laid until `checkout`; a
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

// value: the files below the folder of the copies, as git's typed program needs them: the lock a run of git cut short
// left in a copy, read and taken away.
export type Locks = Pick<Files, 'read' | 'remove'>;

// value: the folder of the copies: its path from the root, which git never climbs into to find a repository, and the
// files below it.
export type Copies = { readonly at: string; readonly locks: Locks };
