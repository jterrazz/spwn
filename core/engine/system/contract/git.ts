import type { Context } from '../../../kernel/confirmation/context.ts';

// value: git, as a typed program of the door: each step one fixed command, never a shell, and none of the owner's
// configuration, hooks or prompts. A copy is a folder a path from the root names; an address is reached over https or
// ssh alone. A clone leaves a copy whose files are not yet laid, and nothing is laid until `checkout`; a fetch takes the
// newest commit of the address's default branch into the copy and answers it, the files of the copy left as they were;
// a checkout lays the files of a commit in the copy, replacing what it held; `changed` answers the files that differ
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
};
