import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: the names the lines of the owner's preferences file give, sorted, and whether it is there.
export type Names = (context: Context) => Promise<readonly [readonly string[], boolean]>;
