import type { Context, Machine } from '@spwn/core/extension';

import type { Load } from '../../domain/programs.ts';
import type { Reading } from '../../domain/reading.ts';

// value: what measures a machine at work, whatever its system.
export type Meter = {
    // invariant: one reading of the machine: its system, how busy it is in whole percent, its memory and its disk. A
    // part it does not say is left out, with why; a machine that says none is an error that says why, never a zero.
    readonly read: (context: Context, machine: Machine) => Promise<Reading>;
};

// value: what says which programs use the processors of a machine, asked only when somebody asks why it is overloaded.
export type Weigher = {
    // invariant: what the processors of the machine do now, by program. A machine that does not say it is an error that
    // says why, never an empty list.
    readonly programs: (context: Context, machine: Machine) => Promise<Load>;
};
