import type { Machine } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Check } from '../../../../../plugin/manifest.ts';
import type { Standing } from '../../domain/item.ts';

// value: what the file a machine follows declares under one key, as the engine reads it: the file's name, the
// document under the key, empty when it says none, and whether the machine follows a file at all; a key read by its
// leaves (`leaves`) is resolved leaf by leaf over the chain.
export type Declared = (
    context: Context,
    machine: string,
    key: string,
    leaves?: boolean,
) => Promise<readonly [file: string, wanted: string, follows: boolean]>;

// value: the checks the plugins of the Library declare, each found by its name; none when no plugin gives it.
export type Shelf = {
    readonly check: (name: string) => Promise<Check | undefined>;
};

// value: what is known of every app the file a machine follows names, and of every app Spwn installed on it, as the
// plugin brick reads them.
export type Items = (context: Context, machine: Machine) => Promise<readonly Standing[]>;
