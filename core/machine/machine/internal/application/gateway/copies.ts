import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: the ids of the copies that may have left something in a machine, as they are kept: one written before its copy
// lays anything, taken away once nothing of it is there. `of` answers the ones of a machine, the oldest first, and
// the ones of the others: a machine made again under a name has none of the one before.
export type Copies = {
    readonly add: (context: Context, machine: string, id: string) => Promise<void>;
    readonly drop: (context: Context, machine: string, id: string) => Promise<void>;
    readonly of: (
        context: Context,
        machine: string,
    ) => Promise<{ readonly here: readonly string[]; readonly others: readonly string[] }>;
};
