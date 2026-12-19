import type { Context, Machine } from '@spwn/core/extension';

import type { Reading } from '../../domain/reading.ts';

// value: what measures a machine at work, whatever its system.
export type Meter = {
    // invariant: one reading of the machine: its system, how busy it is in whole percent, its memory and its disk. A
    // machine that does not say one of them is an error that says why, never a zero.
    readonly read: (context: Context, machine: Machine) => Promise<Reading>;
};
