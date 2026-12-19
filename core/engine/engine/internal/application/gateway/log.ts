import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Line } from '../../../contract/life.ts';

// value: the log the engine writes, read in its own folder whether it is open or not: the file it is written in, by
// its path, empty when the home gives none.
// invariant: a read hands every line the log holds, oldest first, once, then, while it follows, each line written
// after, in order, until its context ends, where it answers; what refuses the read is thrown.
export type Log = {
    readonly file: () => string;
    readonly read: (
        context: Context,
        follow: boolean,
        each: (lines: readonly Line[]) => void,
    ) => Promise<void>;
};
