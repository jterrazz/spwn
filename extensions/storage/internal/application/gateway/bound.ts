import type { Context } from '@spwn/core/extension';

// value: how long one read may take: the context a read is asked in, bounded, and whether the bound has passed. The
// extension reads no clock: the adapter does, so a proof hands a bound of its own.
export type Bound = (context: Context) => readonly [bounded: Context, passed: () => boolean];
