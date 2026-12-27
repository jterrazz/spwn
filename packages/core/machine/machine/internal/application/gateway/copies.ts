import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: the ids of the copies that may have left something in a machine, as they are kept: one written before its copy
// lays anything, taken away once nothing of it is there. `of` answers the ones of a machine, the oldest first, and
// the ones of the others: a machine made again under a name has none of the one before. `at` is the path a copy was to land
// at, empty for one that lays an archive in the temporary folder; a copy written down by an older engine has none.
export type Copies = {
    readonly add: (context: Context, machine: string, id: string, at?: string) => Promise<void>;
    readonly drop: (context: Context, machine: string, id: string) => Promise<void>;
    readonly of: (
        context: Context,
        machine: string,
    ) => Promise<{
        readonly at: ReadonlyMap<string, string>;
        readonly here: readonly string[];
        readonly others: readonly string[];
    }>;
};
