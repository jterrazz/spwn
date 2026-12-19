import type { RootPort } from '../../../../../engine/system/contract/root.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: the one port of root of a machine, which the brick is handed and never reaches for.
export type Root = (context: Context, machine: Machine) => Promise<RootPort>;
