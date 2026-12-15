import type { Machine } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Judged } from '../../../../overview/contract/rows.ts';

// value: the rows of a machine and their verdict, as the overview judges them, read through this brick's handle.
export type Judges = (context: Context, machine: Machine) => Promise<Judged>;
