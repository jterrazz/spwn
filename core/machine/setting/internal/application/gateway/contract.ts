import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Declared } from '../../domain/setting.ts';

// value: the door of the files of the home of the user a machine runs as, which a setting that keeps blocks is
// written through; a machine whose home has no door rejects with why.
export type Homes = (context: Context, machine: Machine) => Promise<Files>;

// value: the settings the store declares, by name.
export type Shelf = {
    readonly setting: (name: string) => Promise<readonly [declared: Declared, found: boolean]>;
};

// value: the value each setting has on each machine: the one writer of what a setting is set to.
export type Values = {
    readonly get: (
        machine: string,
        name: string,
    ) => Promise<readonly [value: string, set: boolean]>;
    readonly set: (machine: string, name: string, value: string) => Promise<void>;
    readonly unset: (machine: string, name: string) => Promise<void>;
};
